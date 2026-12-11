import test from 'node:test';
import assert from 'node:assert/strict';
import { answerSource } from '../src/services/conversation.js';

const results = [
  { title: 'Dispatch', text: 'Dispatch intake, customer reference and service coverage.', route: '/projects/h2ops' },
  { title: 'Journey', text: 'Sales roles, commercial work and career chapters.', route: '/journey/sales' },
  { title: 'Public homepage', text: 'Portfolio introduction and selected work.', route: '/' }
];

test('answer-only responses carry the evidence-backed portfolio route', () => {
  assert.deepEqual(answerSource({ locale: 'en', searchResults: results, currentRoute: '/home',
    reply: 'Nour worked on Dispatch intake and the customer reference.' }), {
    label: 'Open in portfolio',
    route: '/projects/h2ops',
    title: 'Dispatch'
  });
  assert.equal(answerSource({ locale: 'fr', searchResults: results, currentRoute: '/home',
    reply: 'Nour a travaillé sur Dispatch et la réception des demandes.' }).label,
    'Ouvrir dans le portfolio');
});

test('the source follows the answer rather than the first retrieved result', () => {
  assert.equal(answerSource({ searchResults: results, currentRoute: '/home',
    reply: 'Nour’s sales and commercial career is covered in the Journey chapter.' }).route, '/journey/sales');
  assert.equal(answerSource({ searchResults: results, currentRoute: '/home',
    reply: 'This answer is unrelated to any retrieved project.' }), null);
});

test('no source is offered after an action, on the same route, or for unsafe/missing routes', () => {
  assert.equal(answerSource({ actions: [{ type: 'navigate', section: 'projects' }], searchResults: results }), null);
  assert.equal(answerSource({ searchResults: results, currentRoute: '/projects/h2ops' }), null);
  assert.equal(answerSource({ searchResults: [{ title: 'Bad', route: 'https://example.com' }] }), null);
  assert.equal(answerSource({ searchResults: [{ title: 'No route' }] }), null);
  assert.equal(answerSource({ searchResults: [] }), null);
});
