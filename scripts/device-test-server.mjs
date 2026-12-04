import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const requestedBind = process.env.NUPA_DEVICE_TEST_BIND || '';
const port = Math.max(1024, Math.min(65535, Number(process.env.NUPA_DEVICE_TEST_PORT) || 8792));
const explicitLanAddress = process.env.NUPA_DEVICE_TEST_ADDRESS || '';
const mode = process.env.NUPA_DEVICE_TEST_MODE || 'mock';

if (!['mock', 'worker-proxy'].includes(mode)) {
  throw new Error('NUPA_DEVICE_TEST_MODE must be "mock" or "worker-proxy".');
}

function localWorkerOrigin(value) {
  let url;
  try { url = new URL(value || ''); }
  catch { throw new Error('Worker-proxy mode requires NUPA_DEVICE_TEST_WORKER_ORIGIN=http://127.0.0.1:<port>.'); }
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password
    || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Device-test Worker upstream must be a plain HTTP loopback origin (127.0.0.1 only), without credentials, path, query or fragment.');
  }
  return url;
}

const workerOrigin = mode === 'worker-proxy'
  ? localWorkerOrigin(process.env.NUPA_DEVICE_TEST_WORKER_ORIGIN)
  : null;

function privateIpv4(value) {
  const parts = value.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168);
}

function usableIpv4(value) {
  return privateIpv4(value) || (value === '127.0.0.1' && requestedBind === '127.0.0.1');
}

function lanAddress() {
  if (requestedBind === '127.0.0.1') return explicitLanAddress === '127.0.0.1' || !explicitLanAddress ? '127.0.0.1' : null;
  if (requestedBind) return privateIpv4(requestedBind) ? requestedBind : null;
  if (explicitLanAddress && privateIpv4(explicitLanAddress)) return explicitLanAddress;
  for (const values of Object.values(os.networkInterfaces())) {
    for (const item of values || []) {
      if (item.family === 'IPv4' && !item.internal && privateIpv4(item.address)) return item.address;
    }
  }
  return null;
}

function sendJson(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  response.end(JSON.stringify(body));
}

async function readBody(request, max = 16_384) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > max) throw new Error('BODY_TOO_LARGE');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const sessions = new Map();
function view(session) {
  return {
    id: session.id, locale: session.locale, summary: '', state: { consent: session.consent }, turnCount: 0,
    createdAt: session.createdAt, updatedAt: session.createdAt, expiresAt: session.createdAt + 86_400_000, messages: []
  };
}

async function api(request, response, pathname) {
  if (pathname === '/api/meta' && request.method === 'GET') {
    return sendJson(response, 200, {
      version: 'isolated-device-mock', voiceGateway: false, locales: ['auto', 'en', 'fr'], corpus: { documents: 0, chunks: 0 },
      flags: { assistant_enabled: true, text_enabled: true, live_enabled: false }, tools: []
    });
  }
  if (pathname === '/api/owner' && request.method === 'POST') return sendJson(response, 200, { ownerToken: randomBytes(32).toString('hex') });
  if (pathname === '/api/session' && request.method === 'POST') {
    let body = {};
    try { body = await readBody(request); } catch { return sendJson(response, 400, { error: { code: 'INVALID_JSON', message: 'Invalid request' } }); }
    const session = { id: randomUUID(), locale: ['en', 'fr'].includes(body.locale) ? body.locale : 'en', consent: body.consent || null, createdAt: Date.now() };
    sessions.set(session.id, session);
    return sendJson(response, 201, { session: view(session) });
  }
  const consent = pathname.match(/^\/api\/session\/([a-f0-9-]{36})\/consent$/i);
  if (consent && request.method === 'POST') {
    const session = sessions.get(consent[1]);
    if (!session) return sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Session not found' } });
    let body = {};
    try { body = await readBody(request); } catch { return sendJson(response, 400, { error: { code: 'INVALID_JSON', message: 'Invalid request' } }); }
    session.consent = body.consent || null;
    return sendJson(response, 200, { session: view(session) });
  }
  const sessionMatch = pathname.match(/^\/api\/session\/([a-f0-9-]{36})$/i);
  if (sessionMatch && request.method === 'GET') {
    const session = sessions.get(sessionMatch[1]);
    if (!session) return sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Session not found' } });
    return sendJson(response, 200, { session: view(session), flags: { assistant_enabled: true, text_enabled: true, live_enabled: false } });
  }
  if (pathname === '/api/chat' && request.method === 'POST') {
    let body = {};
    try { body = await readBody(request); } catch { return sendJson(response, 400, { error: { code: 'INVALID_JSON', message: 'Invalid request' } }); }
    const locale = body.locale === 'fr' ? 'fr' : 'en';
    const reply = locale === 'fr'
      ? 'Réponse synthétique du test local. Aucun fournisseur réel ni service externe n’a été contacté.'
      : 'Synthetic device-test reply. No real provider or external service was contacted.';
    const result = { sessionId: typeof body.sessionId === 'string' ? body.sessionId : '', locale, reply, actions: [], usage: {}, costUsdMicros: 0, summaryUpdated: false, budget: {}, rateLimit: {} };
    response.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    response.end(`${JSON.stringify({ type: 'accepted', version: 1 })}\n${JSON.stringify({ type: 'text_delta', text: reply })}\n${JSON.stringify({ type: 'completed', result })}\n`);
    return;
  }
  if (pathname.startsWith('/api/live/') || pathname.startsWith('/api/crm/') || pathname.startsWith('/api/tools/')) {
    return sendJson(response, 503, { error: { code: 'DEVICE_MOCK_DISABLED', message: 'Voice, CRM and tools are disabled in the isolated device harness.' } });
  }
  return sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Mock API route not found.' } });
}

function deviceRouteAllowed(pathname) {
  return pathname === '/api/meta'
    || pathname === '/api/owner'
    || pathname === '/api/session'
    || /^\/api\/session\/[a-f0-9-]{36}(?:\/consent)?$/i.test(pathname)
    || pathname === '/api/chat'
    || pathname === '/api/live/gateway-ticket'
    || pathname === '/api/live/gateway'
    || pathname === '/api/live/end'
    || pathname === '/api/live/turn'
    || pathname === '/api/tools/execute';
}

function proxyApi(request, response, pathname) {
  if (!deviceRouteAllowed(pathname)) {
    return sendJson(response, 403, { error: { code: 'DEVICE_TEST_ROUTE_BLOCKED', message: 'This route is disabled in the isolated device-test proxy.' } });
  }
  const target = new URL(request.url, workerOrigin);
  const headers = { ...request.headers, host: workerOrigin.host };
  const upstream = http.request({
    hostname: workerOrigin.hostname,
    port: workerOrigin.port || 80,
    method: request.method,
    path: `${target.pathname}${target.search}`,
    headers
  }, (upstreamResponse) => {
    if (upstreamResponse.statusCode >= 300 && upstreamResponse.statusCode < 400 && upstreamResponse.headers.location) {
      upstreamResponse.resume();
      return sendJson(response, 502, { error: { code: 'DEVICE_TEST_REDIRECT_BLOCKED', message: 'Redirects are blocked in the isolated device-test proxy.' } });
    }
    const responseHeaders = { ...upstreamResponse.headers };
    for (const name of ['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade']) {
      delete responseHeaders[name];
    }
    response.writeHead(upstreamResponse.statusCode || 502, responseHeaders);
    upstreamResponse.pipe(response);
  });
  upstream.on('error', () => {
    if (!response.headersSent) sendJson(response, 502, { error: { code: 'DEVICE_TEST_WORKER_UNAVAILABLE', message: 'The pinned local test Worker is unavailable; no fallback destination is configured.' } });
    else response.destroy();
  });
  request.on('aborted', () => upstream.destroy());
  request.pipe(upstream);
}

const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'], ['.woff2', 'font/woff2'], ['.json', 'application/json; charset=utf-8'], ['.webmanifest', 'application/manifest+json']
]);

if (!existsSync(path.join(dist, 'index.html'))) {
  throw new Error('Missing dist/index.html. Run `npm run build` before starting the isolated device harness.');
}
const address = lanAddress();
if (!address || !usableIpv4(address)) throw new Error('No private IPv4 LAN address found. Set NUPA_DEVICE_TEST_ADDRESS to this device’s private IPv4 address, or bind explicitly to 127.0.0.1 for a local-only smoke test.');
const host = requestedBind || address;

const certDir = await mkdtemp(path.join(os.tmpdir(), 'nupa-device-test-'));
const keyPath = path.join(certDir, 'key.pem');
const certPath = path.join(certDir, 'cert.pem');
try {
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyPath, '-out', certPath,
    '-days', '7', '-subj', `/CN=${address}`, '-addext', `subjectAltName=IP:${address},DNS:localhost`
  ], { stdio: 'ignore' });
} catch (error) {
  await rm(certDir, { recursive: true, force: true });
  throw new Error(`Could not create the short-lived local TLS certificate: ${error.message}`);
}

const options = { key: await readFile(keyPath), cert: await readFile(certPath) };
const server = https.createServer(options, async (request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, `https://${request.headers.host}`).pathname); }
  catch { return sendJson(response, 400, { error: { code: 'BAD_URL', message: 'Invalid URL.' } }); }
  if (pathname.startsWith('/api/')) {
    return mode === 'worker-proxy' ? proxyApi(request, response, pathname) : api(request, response, pathname);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return sendJson(response, 405, { error: { code: 'METHOD_NOT_ALLOWED', message: 'Static files are read-only.' } });
  const requested = pathname === '/' ? '/index.html' : pathname;
  const file = path.resolve(dist, `.${requested}`);
  if (!file.startsWith(`${dist}${path.sep}`) && file !== path.join(dist, 'index.html')) return sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Not found.' } });
  try {
    const info = await readFile(file);
    response.writeHead(200, { 'content-type': mime.get(path.extname(file)) || 'application/octet-stream', 'content-length': info.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    response.end(request.method === 'HEAD' ? undefined : info);
  } catch {
    sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Not found.' } });
  }
});

server.on('upgrade', (request, socket, head) => {
  const requestUrl = new URL(request.url || '/', `https://${request.headers.host || 'localhost'}`);
  if (mode !== 'worker-proxy' || requestUrl.pathname !== '/api/live/gateway') {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  const upstream = http.request({
    hostname: workerOrigin.hostname,
    port: workerOrigin.port || 80,
    method: request.method,
    path: `${requestUrl.pathname}${requestUrl.search}`,
    headers: { ...request.headers, host: workerOrigin.host }
  });
  upstream.on('upgrade', (upstreamResponse, upstreamSocket, upstreamHead) => {
    const status = `HTTP/1.1 ${upstreamResponse.statusCode || 101} ${upstreamResponse.statusMessage || 'Switching Protocols'}\r\n`;
    const responseHeaders = Object.entries(upstreamResponse.headers)
      .flatMap(([name, value]) => (Array.isArray(value) ? value.map((entry) => [name, entry]) : [[name, value]]))
      .map(([name, value]) => `${name}: ${value}\r\n`).join('');
    socket.write(`${status}${responseHeaders}\r\n`);
    if (upstreamHead.length) socket.write(upstreamHead);
    if (head.length) upstreamSocket.write(head);
    socket.pipe(upstreamSocket);
    upstreamSocket.pipe(socket);
    socket.on('error', () => upstreamSocket.destroy());
    upstreamSocket.on('error', () => socket.destroy());
    upstreamSocket.on('close', () => socket.destroy());
    socket.on('close', () => upstreamSocket.destroy());
  });
  upstream.on('response', (upstreamResponse) => {
    socket.write(`HTTP/1.1 ${upstreamResponse.statusCode || 502} ${upstreamResponse.statusMessage || 'Bad Gateway'}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.destroy();
  });
  upstream.on('error', () => {
    socket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  });
  upstream.end();
});

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await new Promise((resolve) => server.close(resolve));
  await rm(certDir, { recursive: true, force: true });
}
process.once('SIGINT', () => { void close().then(() => process.exit(0)); });
process.once('SIGTERM', () => { void close().then(() => process.exit(0)); });
server.listen(port, host, () => {
  console.log(`Isolated Nupa device harness: https://${address}:${port}/?ainour-device-test=1#/home`);
  console.log(`${requestedBind === '127.0.0.1' ? 'Local computer' : 'MacBook and device'}: https://${requestedBind === '127.0.0.1' ? 'localhost' : address}:${port}/?ainour-device-test=1#/home`);
  console.log(`Temporary self-signed certificate for optional manual installation: ${certPath}`);
  if (mode === 'mock') {
    console.log('Mock API only: no Gemini, Google, Resend, CRM, Calendar, provider credentials, or external API calls. Live voice is disabled.');
  } else {
    console.log(`Worker-proxy mode: API calls are pinned to ${workerOrigin.origin}; arbitrary upstreams, admin, webhook and CRM routes are blocked. There is no production fallback.`);
    console.log('The Worker must use a fresh local D1, keep CRM/Calendar/email writes disabled, and store any separately approved provider credential server-side only. Provider traffic can occur only after that local Worker is explicitly configured and a user starts a test.');
  }
  console.log('The certificate is self-signed and valid for 7 days. Do not install/trust it unless you approve doing so on the test device.');
  console.log('Press Ctrl-C to stop the server and remove the temporary private key.');
});
