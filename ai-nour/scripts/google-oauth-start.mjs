import { workerRequest } from './google-oauth-local.mjs';

let response;
try {
  response = await workerRequest('/api/admin/google/oauth/start', { method: 'POST' });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

if (response) {
  if (!response.ok) {
    console.error(`Google OAuth could not be started (HTTP ${response.status}). Verify release readiness and private operator configuration.`);
    process.exitCode = 1;
  } else {
    let payload;
    try { payload = await response.json(); } catch {}
    let authorization;
    try { authorization = new URL(payload?.authorizationUrl); } catch {}
    if (!authorization || authorization.protocol !== 'https:' || authorization.hostname !== 'accounts.google.com'
        || authorization.pathname !== '/o/oauth2/v2/auth' || !Number.isFinite(Number(payload?.expiresAt))) {
      console.error('Production Worker returned an invalid Google authorization response.');
      process.exitCode = 1;
    } else {
      console.log('Open this one-time Google authorization URL in your browser and confirm you are using the approved owner account:');
      console.log(authorization.toString());
      console.log(`OAuth state expires at ${new Date(Number(payload.expiresAt)).toISOString()}. No credential has been retrieved or installed.`);
    }
  }
}
