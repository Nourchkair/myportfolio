const TRUSTED_API_ORIGINS = new Set(['https://api.nourchkair.com']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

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
  defaultBase = local ? 'http://127.0.0.1:8789' : 'https://api.nourchkair.com'
} = {}) {
  const fallback = clean(defaultBase);
  let raw = '';
  try {
    raw = new URLSearchParams(search).get('ainour-api') || '';
  } catch {
    return fallback;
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
