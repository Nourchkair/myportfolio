const TRUSTED_API_ORIGINS = new Set(['https://api.nourchkair.com']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function privateLanHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (LOCAL_HOSTS.has(host) || host === '::1' || host.endsWith('.local')) return true;
  const octets = host.split('.').map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    if (!/^[0-9a-f:]+$/i.test(host) || !host.includes(':')) return false;
    const firstGroup = host.split(':')[0];
    if (!firstGroup) return false;
    const prefix = Number.parseInt(firstGroup, 16);
    return (prefix >= 0xfc00 && prefix <= 0xfdff) || (prefix >= 0xfe80 && prefix <= 0xfebf);
  }
  return octets[0] === 10
    || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    || (octets[0] === 192 && octets[1] === 168);
}

function clean(value) {
  return String(value || '').replace(/\/+$/, '');
}

/**
 * Resolve the API origin without allowing a link parameter to redirect
 * production session credentials to an arbitrary host.
 *
 * Local development may point at a local HTTP origin. Production may only
 * use the explicitly trusted API origin. Malformed, credentialed,
 * non-HTTP(S) or untrusted overrides fall back to the built-in origin.
 */
export function resolveApiBase({
  search = '',
  local = false,
  deviceTest = false,
  currentOrigin = '',
  defaultBase = local ? 'http://127.0.0.1:8789' : 'https://api.nourchkair.com'
} = {}) {
  const fallback = clean(defaultBase);
  let raw = '';
  try {
    const params = new URLSearchParams(search);
    raw = params.get('ainour-api') || '';
    if (deviceTest) {
      // Device QA is same-origin and opt-in. Never accept an override or fall
      // back to the production API while the test mode is selected.
      if (raw || params.get('ainour-device-test') !== '1') return null;
      const origin = new URL(currentOrigin);
      if (origin.protocol !== 'https:' || origin.username || origin.password || !privateLanHost(origin.hostname)) return null;
      return origin.origin;
    }
  } catch {
    return deviceTest ? null : fallback;
  }
  if (!local && currentOrigin) {
    try {
      const page = new URL(currentOrigin);
      if (privateLanHost(page.hostname)) return null;
    } catch {
      return null;
    }
  }
  if (!raw) return fallback;

  let url;
  try {
    url = new URL(raw);
  } catch {
    return fallback;
  }
  if (url.username || url.password) return fallback;
  if (!['http:', 'https:'].includes(url.protocol)) return fallback;

  if (local) {
    if (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)) return url.origin;
    if (url.protocol === 'https:' && TRUSTED_API_ORIGINS.has(url.origin)) return url.origin;
    return fallback;
  }

  if (url.protocol === 'https:' && TRUSTED_API_ORIGINS.has(url.origin)) return url.origin;
  return fallback;
}

export function trustedApiOrigins() {
  return [...TRUSTED_API_ORIGINS];
}
