import { workerRequest, fs, path, projectDir } from './google-oauth-local.mjs';
import { loadConfig } from '../src/config.js';

const outputPath = path.join(projectDir, '.google-oauth-handoff.json');
if (fs.existsSync(outputPath)) {
  console.error('A private Google OAuth handoff file already exists. Move it securely before retrieving another token.');
  process.exit(1);
}

const expectedScopes = loadConfig({
  APP_ENV: 'test', PROTOTYPE_ACCESS_KEY: 'local', ADMIN_TOKEN: 'local', GEMINI_API_KEY: 'local'
}).google.oauthScopes;

let response;
try {
  response = await workerRequest('/api/admin/google/oauth/handoff');
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

if (response.status === 404) {
  console.error('No completed one-time Google OAuth handoff is available yet. Complete the browser authorization, then retry.');
  process.exit(1);
}
if (!response.ok) {
  console.error(`Google OAuth handoff failed (HTTP ${response.status}). No credential was written locally.`);
  process.exit(1);
}

let payload;
try { payload = await response.json(); } catch {}
if (typeof payload?.refreshToken !== 'string' || payload.refreshToken.length < 16
    || !Array.isArray(payload.scopes) || payload.scopes.length !== expectedScopes.length
    || expectedScopes.some((scope) => !payload.scopes.includes(scope))) {
  console.error('The protected Worker returned an invalid one-time handoff. Start a new authorization attempt.');
  process.exit(1);
}

let descriptor;
try {
  descriptor = fs.openSync(outputPath, 'wx', 0o600);
  fs.writeFileSync(descriptor, `${JSON.stringify(payload)}\n`, { encoding: 'utf8' });
  fs.fsyncSync(descriptor);
  fs.closeSync(descriptor);
  descriptor = undefined;
  fs.chmodSync(outputPath, 0o600);
} catch {
  if (descriptor !== undefined) fs.closeSync(descriptor);
  console.error('The one-time token was received but could not be stored securely. Do not retry automatically; reauthorize after investigating local disk permissions.');
  process.exit(1);
}

console.log('The one-time refresh credential was written to the ignored, owner-only local file .google-oauth-handoff.json.');
console.log('It was not printed, returned to a browser, committed, or installed as a Worker secret.');
