export const CONSENT_VERSION = '2026-12-08-v2.1';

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
    acceptedAction: input.acceptedAction,
    termsVersion: CONSENT_VERSION,
    privacyVersion: CONSENT_VERSION,
    acceptedAt: timestamp(input.acceptedAt, now)
  };
}

export function normalizeContactConsent(input, now = Date.now()) {
  if (!input || typeof input !== 'object') return null;
  if (input.contactProcessingAccepted !== true || input.acceptedAction !== 'contact') return null;
  if (input.privacyVersion !== CONSENT_VERSION) return null;
  return {
    contactProcessingAccepted: true,
    acceptedAction: 'contact',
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

export function sessionHasCurrentContactConsent(session) {
  return Boolean(session?.state?.contactFlow === true && normalizeContactConsent(session?.state?.contactConsent));
}
