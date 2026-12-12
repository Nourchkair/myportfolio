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

test('Nupa gets general humour guidance without turning the BRAIN name into a scripted joke', () => {
  const prompt = buildSystemPrompt({ persona: 'Test persona', locale: 'en', mode: 'text' });
  assert.match(prompt, /natural, dry wit/i);
  assert.match(prompt, /Never use canned jokes/i);
  assert.match(prompt, /do not call it a joke/i);
  assert.match(prompt, /scripted aside/i);
  assert.doesNotMatch(prompt, /deliberately ridiculous name/i);
  assert.doesNotMatch(prompt, /Example tone/i);
  assert.doesNotMatch(prompt, /clever, self-aware name/i);
  assert.doesNotMatch(prompt, /fresh, light aside/i);
});

test('Safiy-Agent stays Nour\'s own product with no open-source framing', () => {
  const prompt = buildSystemPrompt({ persona: 'Test persona', locale: 'en', mode: 'text' });
  assert.match(prompt, /Safiy-Agent is Nour's own product/i);
  assert.match(prompt, /Never describe it as a fork, derivative, wrapper, port or implementation/i);
});

test('the acquisition guardrail does not place Customer Acquisition under H2Ops', () => {
  assert.doesNotMatch(FACT_GUARDRAILS, /Customer Acquisition is H2Ops/i);
  assert.match(FACT_GUARDRAILS, /repeatable customer\/sales acquisition project/i);
  assert.match(FACT_GUARDRAILS, /B\.R\.A\.I\.N\. is a company knowledge assistant/i);
  assert.match(FACT_GUARDRAILS, /Safiy-Agent is Nour's own product/i);
});
