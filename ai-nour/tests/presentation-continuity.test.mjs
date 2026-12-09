import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearPresentationContinuity,
  PRESENTATION_CONTINUITY_KEY,
  PRESENTATION_CONTINUITY_TTL_MS,
  readPresentationContinuity,
  writePresentationContinuity
} from '../../src/ai-nour/presentation-continuity.js';

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    values
  };
}

const tour = {
  scope: 'highlights',
  locale: 'en',
  stepIds: ['me:intro', 'journey:sales', 'project:acquisition:what'],
  presentedIds: ['me:intro'],
  index: 1,
  caseStudyIds: ['acquisition'],
  excludedProjectIds: [],
  interestTags: ['sales', 'visitor@example.com', '<script>']
};

test('presentation continuity is bounded, session-scoped, and contains no transcript or profile', () => {
  const storage = memoryStorage();
  const saved = writePresentationContinuity({ tour }, storage, 1_000);

  assert.equal(saved.updatedAt, 1_000);
  assert.deepEqual(saved.tour.interestTags, ['sales']);
  assert.deepEqual(readPresentationContinuity(storage, 1_001), saved);
  const serialized = storage.getItem(PRESENTATION_CONTINUITY_KEY);
  assert.doesNotMatch(serialized, /visitor@example|<script>|transcript|profile|conversation/i);
  assert.ok(serialized.length < 10_000);
});

test('recap continuity keeps only first-party routes, the résumé download, and approved LinkedIn', () => {
  const storage = memoryStorage();
  writePresentationContinuity({
    recap: {
      locale: 'fr',
      content: 'Récapitulatif',
      links: [
        { label: 'Portfolio', route: '/professional-overview' },
        { label: 'Résumé', href: 'assets/Nour_Chkair-Resume.pdf', download: 'Nour_Chkair-Resume.pdf' },
        { label: 'LinkedIn', href: 'https://ca.linkedin.com/in/nour-chkair', target: '_blank' },
        { label: 'Injected', route: 'javascript:alert(1)' },
        { label: 'Other origin', href: 'https://example.com' },
        null
      ]
    }
  }, storage, 2_000);

  assert.deepEqual(readPresentationContinuity(storage, 2_001).recap.links.map(({ label }) => label),
    ['Portfolio', 'Résumé', 'LinkedIn']);
});

test('expired, malformed, future-dated, and unsupported records fail closed', () => {
  const expired = memoryStorage({
    [PRESENTATION_CONTINUITY_KEY]: JSON.stringify({
      version: 1, updatedAt: 1_000, tour
    })
  });
  assert.equal(readPresentationContinuity(expired, 1_000 + PRESENTATION_CONTINUITY_TTL_MS + 1), null);
  assert.equal(expired.getItem(PRESENTATION_CONTINUITY_KEY), null);

  for (const raw of ['not-json', JSON.stringify({ version: 2, updatedAt: 1_000, tour }),
    JSON.stringify({ version: 1, updatedAt: 62_001, tour })]) {
    const storage = memoryStorage({ [PRESENTATION_CONTINUITY_KEY]: raw });
    assert.equal(readPresentationContinuity(storage, 1_000), null);
    assert.equal(storage.getItem(PRESENTATION_CONTINUITY_KEY), null);
  }
});

test('storage failures are non-fatal and reset clears only this continuity record', () => {
  const blocked = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
    removeItem() { throw new Error('blocked'); }
  };
  assert.equal(readPresentationContinuity(blocked), null);
  assert.equal(writePresentationContinuity({ tour }, blocked), null);
  assert.doesNotThrow(() => clearPresentationContinuity(blocked));

  const storage = memoryStorage();
  writePresentationContinuity({ tour }, storage);
  clearPresentationContinuity(storage);
  assert.equal(storage.getItem(PRESENTATION_CONTINUITY_KEY), null);
});
