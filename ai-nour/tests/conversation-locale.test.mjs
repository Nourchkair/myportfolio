import test from 'node:test';
import assert from 'node:assert/strict';
import { detectMessageLocale } from '../../src/ai-nour/chat-feedback.js';
import { nextConversationLocale, requestedConversationLocale } from '../../src/ai-nour/conversation-locale.js';

test('noisy non-French fragments do not flip the conversation language', () => {
  const fragments = ['¿Quieres beber fresh?', 'Ich mache', 'am Befehlsschiff', 'que ya', '¿Qué?'];
  for (const message of fragments) {
    assert.equal(detectMessageLocale(message), null, message);
    const next = nextConversationLocale({ message, current: 'en' });
    assert.equal(next.locale, 'en', message);
  }
});

test('a conclusive French sentence switches immediately, but short fragments need two turns', () => {
  const sentence = nextConversationLocale({
    message: 'Je souhaite contacter Nour pour un projet professionnel.',
    current: 'en'
  });
  assert.equal(sentence.locale, 'fr');

  const first = nextConversationLocale({ message: 'un, a, book', current: 'en' });
  assert.equal(first.locale, 'en');
  assert.equal(first.evidence?.locale, 'fr');
  const second = nextConversationLocale({ message: 'un, a, book', current: 'en', evidence: first.evidence });
  assert.equal(second.locale, 'fr');
});

test('an explicit request pins the language until another explicit request', () => {
  assert.equal(requestedConversationLocale('Continue in English, please.'), 'en');
  assert.equal(requestedConversationLocale('On continue en français.'), 'fr');
  const pinned = nextConversationLocale({ message: 'Parlez français, s’il vous plaît.', current: 'en' });
  assert.equal(pinned.locale, 'fr');
  assert.equal(pinned.lock, 'fr');
  const ignored = nextConversationLocale({
    message: 'Je souhaite contacter Nour pour un projet professionnel.',
    current: 'fr',
    lock: pinned.lock
  });
  assert.equal(ignored.locale, 'fr');
  const switched = nextConversationLocale({ message: 'Switch to English.', current: 'fr', lock: pinned.lock });
  assert.equal(switched.locale, 'en');
  assert.equal(switched.lock, 'en');
});

test('a greeting is strong enough to switch without waiting for a second turn', () => {
  assert.equal(nextConversationLocale({ message: 'Bonjour', current: 'en' }).locale, 'fr');
});
