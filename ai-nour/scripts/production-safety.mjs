import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const envPath = path.join(root, '.dev.vars.production');
if (!fs.existsSync(envPath)) throw new Error('Production read-only check is blocked: ai-nour/.dev.vars.production is missing');
const admin = Object.fromEntries(fs.readFileSync(envPath, 'utf8').split(/\r?\n/).filter((line) => line && !line.startsWith('#')).map((line) => {
  const index = line.indexOf('=');
  return [line.slice(0, index), line.slice(index + 1)];
}));
const base = process.env.PRODUCTION_API_URL || 'https://api.nourchkair.com';
const results = [];
const check = (name, pass, detail = {}) => results.push({ name, pass: Boolean(pass), detail });

async function request(pathname, { method = 'GET', adminAuth = false, body } = {}) {
  const headers = {};
  if (adminAuth) headers.authorization = `Bearer ${admin.ADMIN_TOKEN}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(base + pathname, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  let parsed = {};
  try { parsed = text ? JSON.parse(text) : {}; } catch {}
  return { status: response.status, body: parsed };
}

const health = await request('/api/health');
check('production health endpoint', health.status === 200 && health.body.ok === true && health.body.d1 === true, { status: health.status, d1: health.body.d1 });

const meta = await request('/api/meta');
check('public voice is not exposed before gateway approval', meta.status === 200 && meta.body.flags?.live_enabled === false && meta.body.voiceGateway === false, { status: meta.status, flags: meta.body.flags, voiceGateway: meta.body.voiceGateway });

// No credentials or session id are supplied. The production guard must reject
// this before prototype auth, provider setup, token minting or a spend reserve.
const directToken = await request('/api/live/token', { method: 'POST', body: { locale: 'en' } });
check('legacy direct-token path fails closed', directToken.status === 503 && directToken.body.error?.code === 'UNAVAILABLE', { status: directToken.status, error: directToken.body.error?.code });

const status = await request('/api/admin/status', { adminAuth: true });
const budget = status.body.budget || {};
check('approved daily and monthly caps are deployed', status.status === 200 && budget.dailyCapUsdMicros === 2_000_000 && budget.monthlyCapUsdMicros === 15_000_000, { status: status.status, dailyCapUsdMicros: budget.dailyCapUsdMicros, monthlyCapUsdMicros: budget.monthlyCapUsdMicros });
check('spend and held reservations are within both caps', status.status === 200 && budget.allowed === true && budget.dailyUsdMicros <= 2_000_000 && budget.monthlyUsdMicros <= 15_000_000 && budget.heldReservationsUsdMicros === 0, { allowed: budget.allowed, dailyUsdMicros: budget.dailyUsdMicros, monthlyUsdMicros: budget.monthlyUsdMicros, heldReservationsUsdMicros: budget.heldReservationsUsdMicros });

const output = {
  generatedAt: new Date().toISOString(),
  base,
  passed: results.filter((item) => item.pass).length,
  failed: results.filter((item) => !item.pass).length,
  total: results.length,
  results
};
fs.writeFileSync(path.join(root, 'results/production-safety.json'), JSON.stringify(output, null, 2));
console.log(JSON.stringify(output, null, 2));
if (output.failed) process.exitCode = 1;
