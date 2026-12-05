export const CONSENT_VERSION = '2026-12-05-v1.8';

function timestamp(value, fallback) {
  const parsed = typeof value === 'string' ? Date.parse(value) : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, fallback) : fallback;
}

export function normalizeConsent(input, now = Date.now()) {
  if (!input || typeof input !== 'object') return null;
  if (input.age18 !== true) return null;
  if (input.termsAccepted !== true || input.privacyAccepted !== true) return null;
  if (input.acceptedAction !== 'lets_explore') return null;
  if (input.termsVersion !== CONSENT_VERSION || input.privacyVersion !== CONSENT_VERSION) return null;
  return {
    age18: true,
    termsAccepted: true,
    privacyAccepted: true,
    acceptedAction: 'lets_explore',
    termsVersion: CONSENT_VERSION,
    privacyVersion: CONSENT_VERSION,
    acceptedAt: timestamp(input.acceptedAt, now)
  };
}

export function isValidConsent(input, now = Date.now()) {
  return Boolean(normalizeConsent(input, now));
}

export function sessionHasCurrentConsent(session) {
  return Boolean(normalizeConsent(session?.state?.consent));
}
