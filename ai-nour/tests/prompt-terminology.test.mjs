import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt } from '../src/sessions/manager.js';
import { FACT_GUARDRAILS } from '../src/knowledge/grounding.js';

test('text and live prompts carry the canonical BRAIN expansion and French contractor terminology', () => {
  for (const mode of ['text', 'live']) {
    const prompt = buildSystemPrompt({ persona: 'Test persona', locale: 'fr', mode });
    assert.match(prompt, /Because Remembering Anything Is Nightmarish/, mode);
    assert.match(prompt, /sous-traitant/i, mode);
    assert.doesNotMatch(prompt, /Business Research and Intelligence Node/i, mode);
  }
});

test('Nupa gets general humour guidance and respects the BRAIN name', () => {
  const prompt = buildSystemPrompt({ persona: 'Test persona', locale: 'en', mode: 'text' });
  assert.match(prompt, /natural, dry wit/i);
  assert.match(prompt, /Never use canned jokes/i);
  assert.match(prompt, /clever, self-aware name/i);
  assert.match(prompt, /do not call the name a joke/i);
  assert.doesNotMatch(prompt, /deliberately ridiculous name/i);
  assert.doesNotMatch(prompt, /Example tone/i);
});

test('the acquisition guardrail does not place Customer Acquisition under H2Ops', () => {
  assert.doesNotMatch(FACT_GUARDRAILS, /Customer Acquisition is H2Ops/i);
  assert.match(FACT_GUARDRAILS, /repeatable customer\/sales acquisition project/i);
});
