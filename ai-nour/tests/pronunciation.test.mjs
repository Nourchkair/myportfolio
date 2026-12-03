import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt } from '../src/sessions/manager.js';
import { PRONUNCIATION_ENTRIES, pronunciationGuidance, writtenNameGuidance } from '../src/sessions/pronunciation.js';

test('pronunciation dictionary contains the required spoken forms', () => {
  const brain = PRONUNCIATION_ENTRIES.find((entry) => entry.id === 'brain');
  const nour = PRONUNCIATION_ENTRIES.find((entry) => entry.id === 'nour-chkair');
  assert.equal(brain.written, 'B.R.A.I.N.');
  assert.equal(brain.spoken.en, 'brain');
  assert.equal(nour.written, 'Nour Chkair');
  assert.equal(nour.spoken.en, 'Nour Chkèr');
  assert.equal(nour.spoken.fr, 'Nour Chkèr');
});

test('English and French voice guidance is compact and explicit', () => {
  for (const locale of ['en', 'fr']) {
    const guidance = pronunciationGuidance(locale);
    assert.match(guidance, /Nour Chkèr/);
    assert.match(guidance, /French è/);
    assert.match(guidance, /Chk-eye-er/);
    assert.match(guidance, /brain/);
    assert.match(guidance, /original spelling|forme écrite originale/);
    assert.doesNotMatch(guidance, /Noor Shkair/);
    assert.ok(guidance.length < 1500, `guidance length ${guidance.length}`);
  }
});

test('written names remain canonical in text and voice prompts', () => {
  const text = buildSystemPrompt({ persona: 'Persona', mode: 'text', locale: 'en' });
  const liveEn = buildSystemPrompt({ persona: 'Persona', mode: 'live', locale: 'en' });
  const liveFr = buildSystemPrompt({ persona: 'Persona', mode: 'live', locale: 'fr' });
  assert.match(text, /Written names:/);
  assert.match(text, /Nour Chkair/);
  assert.match(text, /B\.R\.A\.I\.N\./);
  assert.doesNotMatch(text, /Nour Chkèr/);
  for (const live of [liveEn, liveFr]) {
    assert.match(live, /PRONUNCIATION|PRONONCIATION/);
    assert.match(live, /Nour Chkèr/);
    assert.match(live, /brain/);
    assert.match(live, /written|Written|À l’écrit/);
  }
});

test('Live voice prompt preserves the first-party receptionist authorization boundary in both locales', () => {
  for (const locale of ['en', 'fr']) {
    const prompt = buildSystemPrompt({ persona: 'Persona', mode: 'live', locale });
    assert.match(prompt, /ordinary portfolio questions as ordinary conversation/i);
    assert.match(prompt, /lookupMeetingAvailability/);
    assert.match(prompt, /selectMeetingSlot/);
    assert.match(prompt, /spoken “yes”/);
    assert.match(prompt, /first-party confirmation control/);
    assert.match(prompt, /recovery capability/);
  }
});

test('written-name guidance never substitutes phonetic spellings', () => {
  const guidance = writtenNameGuidance();
  assert.match(guidance, /Nour Chkair/);
  assert.match(guidance, /B\.R\.A\.I\.N\./);
  assert.doesNotMatch(guidance, /Nour Chkèr/);
  assert.doesNotMatch(guidance, /Chk-eye-er/);
});
