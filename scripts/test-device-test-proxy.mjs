// Verifies the optional LAN device-test proxy against loopback-only HTTP/WS mocks.
// No provider credentials or external network destinations are used.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const requireAiNour = createRequire(path.join(root, 'ai-nour/package.json'));
const { WebSocket, WebSocketServer } = requireAiNour('ws');
const testTempParent = process.env.NUPA_DEVICE_TEST_TEST_TMPDIR || os.tmpdir();
await mkdir(testTempParent, { recursive: true });
const testTemp = await mkdtemp(path.join(testTempParent, 'device-proxy-test-'));
const certTemp = path.join(testTemp, 'certs');
await mkdir(certTemp, { recursive: true });

function listen(server, port = 0) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve(server.address().port);
    });
  });
}

function closeServer(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}

function requestTls({ port, cert, pathname, method = 'GET', headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const request = https.request({
      hostname: '127.0.0.1', port, path: pathname, method,
      headers, ca: cert, rejectUnauthorized: true
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({
        status: response.statusCode,
        body: Buffer.concat(chunks).toString('utf8'),
        headers: response.headers
      }));
    });
    request.once('error', reject);
    if (body) request.write(body);
    request.end();
  });
}

function waitForOutput(child, bufferRef, predicate, timeoutMs = 15_000) {
  if (predicate(bufferRef.value)) return Promise.resolve(bufferRef.value);
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for device-test server output: ${bufferRef.value}`)), timeoutMs);
    const check = () => {
      if (!predicate(bufferRef.value)) return;
      clearTimeout(timeout);
      child.stdout.removeListener('data', check);
      resolve(bufferRef.value);
    };
    child.stdout.on('data', check);
    child.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Device-test server exited (${code}): ${bufferRef.value}`));
    });
  });
}

let upstream;
let websocketServer;
let proxyProcess;
let clientSocket;
try {
  const received = [];
  let upgradeRequest;
  upstream = http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    received.push({
      path: request.url,
      host: request.headers.host,
      origin: request.headers.origin,
      body: Buffer.concat(chunks).toString('utf8')
    });
    if (request.url === '/api/meta?fixture=redirect') {
      response.writeHead(302, { location: 'https://api.nourchkair.com/api/meta' });
      response.end();
      return;
    }
    response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    response.end(JSON.stringify({ localMock: true, path: request.url }));
  });
  websocketServer = new WebSocketServer({ noServer: true, handleProtocols: (protocols) => protocols.has('nupa-live') ? 'nupa-live' : false });
  upstream.on('upgrade', (request, socket, head) => {
    upgradeRequest = { path: request.url, origin: request.headers.origin, host: request.headers.host };
    websocketServer.handleUpgrade(request, socket, head, (websocket) => {
      websocketServer.emit('connection', websocket, request);
    });
  });
  websocketServer.on('connection', (websocket) => websocket.on('message', (data) => websocket.send(`mock:${data}`)));
  const upstreamPort = await listen(upstream);
  const portProbe = net.createServer();
  const harnessPort = await listen(portProbe);
  await closeServer(portProbe);

  for (const unsafeOrigin of [
    'https://api.nourchkair.com',
    'http://localhost:8789',
    'http://127.0.0.1:8789/api',
    'http://user:secret@127.0.0.1:8789'
  ]) {
    const invalid = spawnSync(process.execPath, [path.join(root, 'scripts/device-test-server.mjs')], {
      cwd: root,
      env: {
        ...process.env,
        NUPA_DEVICE_TEST_BIND: '127.0.0.1',
        NUPA_DEVICE_TEST_ADDRESS: '127.0.0.1',
        NUPA_DEVICE_TEST_MODE: 'worker-proxy',
        NUPA_DEVICE_TEST_WORKER_ORIGIN: unsafeOrigin
      },
      encoding: 'utf8'
    });
    assert.notEqual(invalid.status, 0, `unsafe upstream was accepted: ${unsafeOrigin}`);
    assert.match(invalid.stderr, /loopback origin|loopback/);
  }

  const output = { value: '' };
  proxyProcess = spawn(process.execPath, [path.join(root, 'scripts/device-test-server.mjs')], {
    cwd: root,
    env: {
      ...process.env,
      TMPDIR: certTemp,
      NUPA_DEVICE_TEST_BIND: '127.0.0.1',
      NUPA_DEVICE_TEST_ADDRESS: '127.0.0.1',
      NUPA_DEVICE_TEST_PORT: String(harnessPort),
      NUPA_DEVICE_TEST_MODE: 'worker-proxy',
      NUPA_DEVICE_TEST_WORKER_ORIGIN: `http://127.0.0.1:${upstreamPort}`
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  proxyProcess.stdout.setEncoding('utf8');
  proxyProcess.stderr.setEncoding('utf8');
  proxyProcess.stdout.on('data', (chunk) => { output.value += chunk; });
  proxyProcess.stderr.on('data', (chunk) => { output.value += chunk; });
  await waitForOutput(proxyProcess, output, (value) => value.includes('Worker-proxy mode:'));
  const certLine = output.value.match(/Temporary self-signed certificate for optional manual installation: (.+)/);
  assert.ok(certLine, output.value);
  const certPath = certLine[1].trim();
  const cert = await readFile(certPath);
  const origin = `https://127.0.0.1:${harnessPort}`;

  const forwarded = await requestTls({
    port: harnessPort,
    cert,
    pathname: '/api/session?fixture=1',
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'x-owner-token': 'synthetic-owner-token', 'content-length': '18' },
    body: '{"synthetic":true}'
  });
  assert.equal(forwarded.status, 200, forwarded.body);
  assert.deepEqual(JSON.parse(forwarded.body), { localMock: true, path: '/api/session?fixture=1' });
  assert.deepEqual(received[0], {
    path: '/api/session?fixture=1',
    host: `127.0.0.1:${upstreamPort}`,
    origin,
    body: '{"synthetic":true}'
  });

  const redirectBlocked = await requestTls({ port: harnessPort, cert, pathname: '/api/meta?fixture=redirect' });
  assert.equal(redirectBlocked.status, 502);
  assert.equal(JSON.parse(redirectBlocked.body).error.code, 'DEVICE_TEST_REDIRECT_BLOCKED');
  assert.equal(redirectBlocked.headers.location, undefined);

  const adminBlocked = await requestTls({ port: harnessPort, cert, pathname: '/api/admin/status' });
  assert.equal(adminBlocked.status, 403);
  assert.equal(JSON.parse(adminBlocked.body).error.code, 'DEVICE_TEST_ROUTE_BLOCKED');
  const crmBlocked = await requestTls({ port: harnessPort, cert, pathname: '/api/crm/privacy/deletion-request' });
  assert.equal(crmBlocked.status, 403);
  assert.equal(JSON.parse(crmBlocked.body).error.code, 'DEVICE_TEST_ROUTE_BLOCKED');
  assert.equal(received.length, 2, 'admin and CRM routes must never reach the local Worker');

  clientSocket = new WebSocket(`wss://127.0.0.1:${harnessPort}/api/live/gateway`, ['nupa-live', 'synthetic-gateway', 'synthetic-ticket'], {
    agent: new https.Agent({ ca: cert, rejectUnauthorized: true }),
    origin
  });
  await new Promise((resolve, reject) => {
    clientSocket.once('open', resolve);
    clientSocket.once('error', reject);
  });
  const echoed = new Promise((resolve, reject) => {
    clientSocket.once('message', (data) => resolve(data.toString()));
    clientSocket.once('error', reject);
  });
  clientSocket.send('synthetic-websocket-frame');
  assert.equal(await echoed, 'mock:synthetic-websocket-frame');
  assert.deepEqual(upgradeRequest, {
    path: '/api/live/gateway',
    origin,
    host: `127.0.0.1:${upstreamPort}`
  });
  const socketClosed = new Promise((resolve) => clientSocket.once('close', resolve));
  clientSocket.close();
  await socketClosed;
  clientSocket = null;

  await closeServer(upstream);
  upstream = null;
  const offline = await requestTls({ port: harnessPort, cert, pathname: '/api/meta' });
  assert.equal(offline.status, 502);
  assert.equal(JSON.parse(offline.body).error.code, 'DEVICE_TEST_WORKER_UNAVAILABLE');
  assert.match(JSON.parse(offline.body).error.message, /no fallback destination/i);

  console.log(JSON.stringify({
    result: 'passed',
    checks: ['TLS certificate validation with an explicitly supplied test CA', 'HTTP destination pinned to 127.0.0.1 Worker mock', 'redirect to production blocked before reaching the browser', 'WebSocket upgrade and frame relay pinned to Worker mock', 'admin and CRM routes blocked before proxy', 'unavailable Worker returns local 502 without production fallback'],
    forwardedHttpRequests: received.length,
    workerMockOrigin: `http://127.0.0.1:${upstreamPort}`
  }, null, 2));
} finally {
  clientSocket?.terminate();
  if (proxyProcess && proxyProcess.exitCode === null) {
    proxyProcess.kill('SIGTERM');
    await new Promise((resolve) => proxyProcess.once('exit', resolve));
  }
  if (websocketServer) await new Promise((resolve) => websocketServer.close(() => resolve()));
  if (upstream) await closeServer(upstream);
  await rm(testTemp, { recursive: true, force: true });
}
