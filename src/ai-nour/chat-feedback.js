const FRENCH_STRONG = new Set([
  'bonjour', 'bonsoir', 'salut', 'merci', 'pourquoi', 'combien', 'quand',
  'quel', 'quelle', 'quels', 'quelles', 'francais', 'francaise', 'quebec',
  'quebecois', 'montreal', 'explique', 'expliquer', 'raconte', 'raconter',
  'parle', 'parlez', 'dis', 'dites'
]);
const FRENCH_WORDS = new Set([
  'je', 'j', 'vous', 'nous', 'tu', 'il', 'elle', 'on', 'mon', 'ma', 'mes',
  'ton', 'ta', 'tes', 'son', 'sa', 'ses', 'notre', 'votre', 'leur', 'leurs',
  'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'au', 'aux', 'et', 'ou',
  'mais', 'donc', 'car', 'que', 'qui', 'quoi', 'comment', 'est', 'sont',
  'etait', 'etaient', 'a', 'as', 'ont', 'fait', 'faire', 'avec', 'pour',
  'sans', 'sur', 'dans', 'chez', 'vers', 'projet', 'projets', 'parcours',
  'competence', 'competences', 'travail', 'travaille', 'habite', 'etudie',
  'aime', 'ouvert', 'ouvre', 'montre', 'presente', 'propose', 'oui', 'non',
  'pas', 'plus', 'tres', 'bien', 'aussi', 'alors', 'maintenant', 'ensuite',
  'aujourd', 'hui', 'moi', 'toi', 'lui', 'leur', 'y', 'en'
]);
const ENGLISH_STRONG = new Set([
  'hello', 'hi', 'hey', 'thanks', 'thank', 'please', 'why', 'what', 'where',
  'when', 'which', 'who', 'tell', 'explain', 'describe', 'show', 'open'
]);
const ENGLISH_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'be',
  'been', 'do', 'does', 'did', 'can', 'could', 'would', 'should', 'will',
  'you', 'your', 'i', 'we', 'they', 'he', 'she', 'it', 'my', 'our', 'their',
  'about', 'with', 'for', 'from', 'at', 'in', 'on', 'to', 'of', 'this',
  'that', 'these', 'those', 'project', 'projects', 'work', 'journey',
  'skills', 'experience', 'portfolio', 'background', 'career', 'comment',
  'comments', 'more', 'most', 'any', 'there', 'here', 'how', 'has', 'have'
]);

function tokens(text) {
  const ascii = String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ');
  return new Set(ascii.match(/[a-z]+/g) || []);
}

function score(words, strong, regular) {
  let total = 0;
  for (const word of words) {
    if (strong.has(word)) total += 2;
    else if (regular.has(word)) total += 1;
  }
  return total;
}

/**
 * Detects the language of a single visitor message. Returns null when the
 * message is too short or too ambiguous to justify overriding the language
 * already established by the conversation.
 */
export function detectMessageLocale(text) {
  const value = String(text || '');
  // Inverted punctuation, Spanish/German diacritics and non-Latin scripts are
  // strong evidence that a noisy fragment is not French or English. Ignoring
  // them prevents shared tokens such as "que" or "a" from flipping the
  // conversation language.
  if (/[¿¡ñß]|[\u0400-\u04ff]|[\u0600-\u06ff]|[\u4e00-\u9fff]/u.test(value)) return null;
  const words = tokens(value);
  if (!words.size || [...words].every((word) => word.length === 1)) return null;
  const french = score(words, FRENCH_STRONG, FRENCH_WORDS);
  const english = score(words, ENGLISH_STRONG, ENGLISH_WORDS);
  const accented = /[àâçéèêëîïôùûüÿœ]/i.test(value);
  if (french > english && (french >= 2 || (accented && french >= 1))) return 'fr';
  if (english > french && english >= 2) return 'en';
  return null;
}

/**
 * Keeps the conversation language separate from the UI locale. A detected
 * message wins, then the language already in use, then the server-reported
 * session language, then English.
 */
export function resolveConversationLocale({ message = '', previous = null, server = null } = {}) {
  const detected = detectMessageLocale(message);
  if (detected) return detected;
  if (previous === 'fr' || previous === 'en') return previous;
  if (server === 'fr' || server === 'en') return server;
  return 'en';
}

/**
 * Maps a chat failure to the compact availability state shown outside the
 * conversation thread. Temporary provider problems can recover; budget and
 * network failures need a distinct, longer-lived signal.
 */
export function chatErrorStatus(error) {
  const code = String(error?.code || '');
  const status = Number(error?.status);
  if (code === 'MONTHLY_BUDGET_EXHAUSTED' || code === 'DAILY_BUDGET_EXHAUSTED' || code === 'BUDGET_EXCEEDED') {
    return 'limited';
  }
  if (code === 'NETWORK_ERROR' || (code === 'GEMINI_TEXT_HTTP_ERROR' && status === 402)) {
    return 'offline';
  }
  return 'paused';
}

export function availabilityLabel(kind, locale = 'en') {
  const fr = locale === 'fr';
  if (kind === 'limited') return fr ? 'Clavardage limité' : 'Chat limited';
  if (kind === 'offline') return fr ? 'Clavardage hors ligne' : 'Chat offline';
  return fr ? 'Clavardage en pause' : 'Chat paused';
}

export const CHAT_NOTICE_MS = 5000;
