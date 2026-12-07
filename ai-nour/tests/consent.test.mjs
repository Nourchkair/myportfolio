import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSENT_VERSION, normalizeConsent, normalizeContactConsent, isValidConsent, sessionHasCurrentConsent, sessionHasCurrentContactConsent } from '../src/privacy/consent.js';
import { requireCurrentConsent } from '../src/sessions/manager.js';

test('valid 18+ terms/privacy consent is normalized', () => {
  const consent = normalizeConsent({
    age18: true,
    termsAccepted: true,
    privacyAccepted: true,
    acceptedAction: 'lets_explore',
    termsVersion: CONSENT_VERSION,
    privacyVersion: CONSENT_VERSION,
    acceptedAt: 1234
  });
  assert.deepEqual(consent, {
    age18: true,
    termsAccepted: true,
    privacyAccepted: true,
    acceptedAction: 'lets_explore',
    termsVersion: CONSENT_VERSION,
    privacyVersion: CONSENT_VERSION,
    acceptedAt: 1234
  });
  assert.equal(isValidConsent(consent), true);
});

test('direct Contact authorization is purpose-specific and does not require Nupa age or Terms acceptance', () => {
  const consent = normalizeContactConsent({
    contactProcessingAccepted: true,
    acceptedAction: 'contact',
    privacyVersion: CONSENT_VERSION,
    acceptedAt: 1234
  });
  assert.deepEqual(consent, {
    contactProcessingAccepted: true,
    acceptedAction: 'contact',
    privacyVersion: CONSENT_VERSION,
    acceptedAt: 1234
  });
  const session = { state: { contactFlow: true, contactConsent: consent } };
  assert.equal(sessionHasCurrentContactConsent(session), true);
  assert.equal(sessionHasCurrentConsent(session), false);
  assert.equal(normalizeContactConsent({ acceptedAction: 'contact', privacyVersion: CONSENT_VERSION }), null);
  assert.equal(normalizeContactConsent({ contactProcessingAccepted: true, acceptedAction: 'contact', privacyVersion: 'old' }), null);
  assert.equal(consent?.privacyVersion, CONSENT_VERSION);
  assert.equal(normalizeConsent({
    age18: true,
    termsAccepted: true,
    privacyAccepted: true,
    acceptedAction: 'contact',
    termsVersion: CONSENT_VERSION,
    privacyVersion: CONSENT_VERSION
  }), null);
});

test('missing eligibility or stale policy versions are rejected', () => {
  assert.equal(normalizeConsent(null), null);
  assert.equal(normalizeConsent({ termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION }), null);
  assert.equal(normalizeConsent({ age16: true, termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION }), null);
  assert.equal(normalizeConsent({ age18: true, termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION }), null);
  assert.equal(normalizeConsent({ age18: true, termsAccepted: true, privacyAccepted: false, termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION }), null);
  assert.equal(normalizeConsent({ age18: true, termsAccepted: true, privacyAccepted: true, termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION }), null);
  assert.equal(normalizeConsent({ age18: true, termsVersion: 'old', privacyVersion: CONSENT_VERSION }), null);
  assert.equal(normalizeConsent({ age18: true, termsVersion: CONSENT_VERSION, privacyVersion: 'old' }), null);
  assert.equal(normalizeConsent({ age18: true, termsAccepted: true, privacyAccepted: true, termsVersion: '2026-11-27-v1.4', privacyVersion: '2026-11-27-v1.4' }), null);
  assert.equal(isValidConsent({ age18: true, termsAccepted: true, privacyAccepted: true, acceptedAction: 'lets_explore', termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION }), true);
});

test('existing session consent is checked against the current version', () => {
  assert.equal(sessionHasCurrentConsent({ state: { consent: { age16: true, termsVersion: '2026-11-27', privacyVersion: '2026-11-27' } } }), false);
  assert.equal(sessionHasCurrentConsent({ state: { consent: { age18: true, termsAccepted: true, privacyAccepted: true, acceptedAction: 'lets_explore', termsVersion: CONSENT_VERSION, privacyVersion: CONSENT_VERSION } } }), true);
});

test('Contact processing authorization does not authorize Nupa conversation processing', () => {
  const contactSession = { state: { contactFlow: true, contactConsent: {
    contactProcessingAccepted: true,
    acceptedAction: 'contact',
    privacyVersion: CONSENT_VERSION
  } } };
  assert.throws(() => requireCurrentConsent(contactSession, { publicAccess: false, betaAccessRequired: false }), { code: 'CONSENT_REQUIRED' });
  assert.throws(() => requireCurrentConsent(contactSession, { publicAccess: true }), { code: 'CONSENT_REQUIRED' });
});
