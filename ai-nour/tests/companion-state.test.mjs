import assert from 'node:assert/strict';
import test from 'node:test';
import { createCompanionState, createInterfaceContext, createVoiceState } from '../../src/ai-nour/companion-state.js';

test('companion state factory keeps session inputs and UI defaults explicit', () => {
  const state = createCompanionState({
    key: 'session-key',
    owner: 'owner-token',
    ownerReady: true,
    sessionId: 'session-id',
    locale: 'fr',
    consent: { version: 'test' },
    continuity: { locale: 'fr' }
  });

  assert.equal(state.key, 'session-key');
  assert.equal(state.owner, 'owner-token');
  assert.equal(state.ownerReady, true);
  assert.equal(state.sessionId, 'session-id');
  assert.equal(state.locale, 'fr');
  assert.deepEqual(state.consent, { version: 'test' });
  assert.deepEqual(state.continuity, { locale: 'fr' });
  assert.equal(state.conversation, 'minimized');
  assert.equal(state.voice, 'idle');
  assert.equal(state.ready, false);
  assert.equal(state.presentation.active, false);
});

test('companion, interface and voice factories do not share mutable state', () => {
  const firstState = createCompanionState();
  const secondState = createCompanionState();
  const firstContext = createInterfaceContext();
  const secondContext = createInterfaceContext();
  const firstVoice = createVoiceState({ playbackLead: 0.08 });
  const secondVoice = createVoiceState();

  firstState.messages.push({ content: 'private to this instance' });
  firstContext.recent.push({ label: 'private to this instance' });
  firstVoice.sources.push({ id: 'private to this instance' });
  firstVoice.usageSamples.push({ input: 1 });
  firstVoice.tokenLimits.softLimit = 10;

  assert.deepEqual(secondState.messages, []);
  assert.deepEqual(secondContext.recent, []);
  assert.deepEqual(secondVoice.sources, []);
  assert.deepEqual(secondVoice.usageSamples, []);
  assert.equal(secondVoice.tokenLimits.softLimit, 100000);
  assert.equal(firstVoice.playbackLead, 0.08);
  assert.equal(secondVoice.playbackLead, 0.06);
  assert.notEqual(firstVoice.toolQueue, secondVoice.toolQueue);
});
