import test from 'node:test';
import assert from 'node:assert/strict';
import {
  availabilityLabel,
  chatErrorStatus,
  detectMessageLocale,
  resolveConversationLocale
} from '../../src/ai-nour/chat-feedback.js';

test('message locale detection distinguishes French, English and ambiguous names', () => {
  assert.equal(detectMessageLocale('Où habite Nour ?'), 'fr');
  assert.equal(detectMessageLocale('Bonjour, parle-moi de Safiy-Agent.'), 'fr');
  assert.equal(detectMessageLocale("Qu'est-ce que Nour a fait chez B.R.A.I.N. ?"), 'fr');
  assert.equal(detectMessageLocale('Merci, je vais regarder le parcours.'), 'fr');
  assert.equal(detectMessageLocale('What did Nour do at B.R.A.I.N.?'), 'en');
  assert.equal(detectMessageLocale('Tell me about the Safiy-Agent project'), 'en');
  assert.equal(detectMessageLocale('Safiy-Agent'), null);
  assert.equal(detectMessageLocale('B.R.A.I.N.'), null);
});

test('conversation locale prefers the current message and survives UI changes', () => {
  assert.equal(resolveConversationLocale({ message: 'Parle-moi de Safiy-Agent', previous: 'en', server: 'en' }), 'fr');
  assert.equal(resolveConversationLocale({ message: 'Tell me about Safiy-Agent', previous: 'fr', server: 'fr' }), 'en');
  assert.equal(resolveConversationLocale({ message: 'Safiy-Agent', previous: 'fr', server: 'en' }), 'fr');
  assert.equal(resolveConversationLocale({ message: '', previous: null, server: 'fr' }), 'fr');
  assert.equal(resolveConversationLocale({ message: '', previous: null, server: null }), 'en');
});

test('chat failures map to compact availability states', () => {
  assert.equal(chatErrorStatus({ code: 'DAILY_BUDGET_EXHAUSTED' }), 'limited');
  assert.equal(chatErrorStatus({ code: 'MONTHLY_BUDGET_EXHAUSTED' }), 'limited');
  assert.equal(chatErrorStatus({ code: 'BUDGET_EXCEEDED', details: { scope: 'daily' } }), 'limited');
  assert.equal(chatErrorStatus({ code: 'NETWORK_ERROR' }), 'offline');
  assert.equal(chatErrorStatus({ code: 'GEMINI_TEXT_HTTP_ERROR', status: 402 }), 'offline');
  assert.equal(chatErrorStatus({ code: 'GEMINI_TEXT_HTTP_ERROR', status: 503 }), 'paused');
  assert.equal(chatErrorStatus({ code: 'RATE_LIMITED' }), 'paused');
});

test('availability copy is bilingual', () => {
  assert.equal(availabilityLabel('limited', 'en'), 'Chat limited');
  assert.equal(availabilityLabel('limited', 'fr'), 'Clavardage limité');
  assert.equal(availabilityLabel('offline', 'en'), 'Chat offline');
  assert.equal(availabilityLabel('offline', 'fr'), 'Clavardage hors ligne');
  assert.equal(availabilityLabel('paused', 'en'), 'Chat paused');
  assert.equal(availabilityLabel('paused', 'fr'), 'Clavardage en pause');
});
