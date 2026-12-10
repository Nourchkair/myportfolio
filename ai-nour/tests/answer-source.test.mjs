import test from 'node:test';
import assert from 'node:assert/strict';
import { answerSource } from '../src/services/conversation.js';

const results = [
  { title: 'Dispatch', route: '/projects/h2ops' },
  { title: 'Journey', route: '/journey/sales' },
  { title: 'Public homepage', route: '/' }
];

test('answer-only responses carry the best safe portfolio route', () => {
  assert.deepEqual(answerSource({ locale: 'en', searchResults: results, currentRoute: '/home' }), {
    label: 'Open in portfolio',
    route: '/projects/h2ops',
    title: 'Dispatch'
  });
  assert.equal(answerSource({ locale: 'fr', searchResults: results, currentRoute: '/home' }).label,
    'Ouvrir dans le portfolio');
});

test('no source is offered after an action, on the same route, or for unsafe/missing routes', () => {
  assert.equal(answerSource({ actions: [{ type: 'navigate', section: 'projects' }], searchResults: results }), null);
  assert.equal(answerSource({ searchResults: results, currentRoute: '/projects/h2ops' }), null);
  assert.equal(answerSource({ searchResults: [{ title: 'Bad', route: 'https://example.com' }] }), null);
  assert.equal(answerSource({ searchResults: [{ title: 'No route' }] }), null);
  assert.equal(answerSource({ searchResults: [] }), null);
});
