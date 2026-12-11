import { detectMessageLocale } from './chat-feedback.js?v=3';

export function requestedConversationLocale(message) {
  const text = String(message || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
  if (/\b(?:en|in|speak|parle[rz]?|continue[rz]? en|switch to)\s+(?:francais|french)\b/.test(text)) return 'fr';
  if (/\b(?:en|in|speak|parle[rz]?|continue[rz]? in|switch to)\s+(?:anglais|english)\b/.test(text)) return 'en';
  return null;
}

/**
 * Deterministic conversation-language hysteresis.
 *
 * An explicit request pins the language. Otherwise a conclusive sentence can
 * switch immediately; short ambiguous fragments need two consistent turns.
 * Foreign-script and Spanish/German fragments are ignored upstream by
 * detectMessageLocale.
 */
export function nextConversationLocale({ message = '', current = 'en', lock = null, evidence = null } = {}) {
  const requested = requestedConversationLocale(message);
  if (requested) {
    return { locale: requested, lock: requested, evidence: null };
  }
  if (lock === 'fr' || lock === 'en') {
    return { locale: lock, lock, evidence: null };
  }
  const detected = detectMessageLocale(message);
  if (!detected || detected === current) {
    return { locale: current, lock: null, evidence: null };
  }
  const text = String(message || '');
  const conclusive = /^\s*(?:bonjour|bonsoir|salut|merci|hello|hi|hey|thanks)\b/i.test(text)
    || text.trim().split(/\s+/).filter(Boolean).length >= 4
    || /[.!?]/.test(text);
  if (!conclusive) {
    const nextEvidence = evidence?.locale === detected
      ? { locale: detected, count: evidence.count + 1 }
      : { locale: detected, count: 1 };
    if (nextEvidence.count < 2) {
      return { locale: current, lock: null, evidence: nextEvidence };
    }
  }
  return { locale: detected, lock: null, evidence: null };
}
