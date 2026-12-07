import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(here, '..');

export function loadOperatorEnv() {
  const envPath = path.join(projectDir, '.dev.vars.production');
  let text;
  try {
    const metadata = fs.lstatSync(envPath);
    if (!metadata.isFile() || (metadata.mode & 0o077) !== 0) throw new Error('unsafe file mode');
    text = fs.readFileSync(envPath, 'utf8');
  } catch {
    throw new Error('Private production environment file is missing, unsafe, or not mode 0600');
  }
  const values = Object.fromEntries(text.split(/\r?\n/).filter((line) => line && !line.startsWith('#')).map((line) => {
    const index = line.indexOf('=');
    return index < 0 ? [line, ''] : [line.slice(0, index).trim(), line.slice(index + 1).trim()];
  }));
  if (!values.ADMIN_TOKEN || !values.GOOGLE_OAUTH_OPERATOR_TOKEN) {
    throw new Error('ADMIN_TOKEN and GOOGLE_OAUTH_OPERATOR_TOKEN are required in the private production environment file');
  }
  return { adminToken: values.ADMIN_TOKEN, operatorToken: values.GOOGLE_OAUTH_OPERATOR_TOKEN };
}

export function workerOrigin() {
  const configured = process.env.PHASE1_WORKER_URL || 'https://api.nourchkair.com';
  let origin;
  try { origin = new URL(configured); } catch { throw new Error('Production Worker URL is invalid'); }
  if (origin.origin !== 'https://api.nourchkair.com' || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('OAuth setup is locked to https://api.nourchkair.com');
  }
  return origin.origin;
}

export function operatorHeaders({ adminToken, operatorToken }) {
  return {
    authorization: `Bearer ${adminToken}`,
    'x-google-oauth-operator': operatorToken,
    accept: 'application/json'
  };
}

export async function workerRequest(pathname, { method = 'GET', credentials } = {}) {
  if (!['/api/admin/google/oauth/start', '/api/admin/google/oauth/handoff'].includes(pathname)) {
    throw new Error('Unsupported private OAuth operator endpoint');
  }
  const headers = operatorHeaders(credentials || loadOperatorEnv());
  let response;
  try {
    response = await fetch(`${workerOrigin()}${pathname}`, { method, headers, cache: 'no-store', redirect: 'error' });
  } catch {
    throw new Error('Production OAuth operator endpoint is unreachable');
  }
  return response;
}

export { fs, path, projectDir };
