// Verifies the checked-in Pages _headers policy through a local Pages-like
// static server. This proves the built response policy, not Cloudflare edge
// propagation. Use an authorized preview for the edge check.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES_HEADERS } from './pages-headers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const port = Number(process.env.PHASE7_HEADERS_PORT || 8797);
const output = path.resolve(process.env.PHASE7_HEADERS_RESULTS || 'dist/audit/phase7/pages-headers.json');
const result = { mode: 'local Pages-like static emulation; not Cloudflare edge evidence', checks: [], failures: [] };
const check = (name, pass, detail = {}) => {
  result.checks.push({ name, pass: Boolean(pass), detail });
  if (!pass) result.failures.push(name);
};
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf',
  '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8'
};

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  const pathname = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const file = path.resolve(dist, `.${pathname}`);
  if (!file.startsWith(`${dist}${path.sep}`) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404, { ...PAGES_HEADERS, 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }
  response.writeHead(200, {
    ...PAGES_HEADERS,
    'content-type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream'
  });
  fs.createReadStream(file).pipe(response);
});

async function fetchHeaders(pathname) {
  const response = await fetch(`http://127.0.0.1:${port}${pathname}`);
  return { status: response.status, headers: Object.fromEntries(response.headers.entries()) };
}

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const home = await fetchHeaders('/');
  const script = await fetchHeaders('/src/app/immersive.js');
  const css = await fetchHeaders('/src/styles/app.css');
  const missing = await fetchHeaders('/not-a-real-file.js');

  check('home responds', home.status === 200, { status: home.status });
  check('JavaScript responds with a script MIME type',
    script.status === 200 && script.headers['content-type']?.includes('javascript'), script);
  check('CSS responds with a CSS MIME type',
    css.status === 200 && css.headers['content-type']?.includes('text/css'), css);
  check('missing assets fail with 404', missing.status === 404, { status: missing.status });
  for (const pathname of ['content-security-policy', 'strict-transport-security', 'x-content-type-options',
    'x-frame-options', 'referrer-policy', 'permissions-policy']) {
    check(`${pathname} is present on HTML and script responses`,
      Boolean(home.headers[pathname]) && Boolean(script.headers[pathname]), {
        home: home.headers[pathname], script: script.headers[pathname]
      });
  }
  check('CSP keeps scripts self-only and blocks framing',
    /script-src 'self'/.test(home.headers['content-security-policy']) &&
    /frame-ancestors 'none'/.test(home.headers['content-security-policy']));
  check('CSP permits the trusted API and Gemini WebSocket origins',
    /connect-src[^;]*https:\/\/api\.nourchkair\.com/.test(home.headers['content-security-policy']) &&
    /wss:\/\/api\.nourchkair\.com/.test(home.headers['content-security-policy']) &&
    /wss:\/\/generativelanguage\.googleapis\.com/.test(home.headers['content-security-policy']));
  check('Permissions Policy allows microphone only for self and blocks camera/geolocation',
    /microphone=\(self\)/.test(home.headers['permissions-policy']) &&
    /camera=\(\)/.test(home.headers['permissions-policy']) &&
    /geolocation=\(\)/.test(home.headers['permissions-policy']));

  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, `${JSON.stringify({ generatedAt: new Date().toISOString(), ...result }, null, 2)}\n`);
  console.log(JSON.stringify({ checks: result.checks.length, failures: result.failures }, null, 2));
  if (result.failures.length) process.exitCode = 1;
} finally {
  await new Promise((resolve) => server.close(resolve));
}
