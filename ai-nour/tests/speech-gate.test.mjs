import test from 'node:test';
import assert from 'node:assert/strict';
import { SpeechGate, SPEECH_GATE_DEFAULTS } from '../../src/ai-nour/speech-gate.js';

const BLOCK = SPEECH_GATE_DEFAULTS.blockMs;

function makeGate(now = 0) {
  const gate = new SpeechGate();
  gate.beginSession(now, { calibrationMs: 0 });
  return gate;
}

function feed(gate, levels, { start = 100, playbackActive = false, echoCancellation = true } = {}) {
  let decision = null;
  levels.forEach((level, index) => {
    decision = gate.observe({
      level,
      at: start + index * BLOCK,
      playbackActive,
      echoCancellation,
      blockMs: BLOCK
    });
  });
  return decision;
}

test('isolated microphone spike does not confirm speech', () => {
  const gate = makeGate();
  const decisions = [];
  decisions.push(gate.observe({ level: 900, at: 100, blockMs: BLOCK }));
  for (let index = 1; index < 20; index += 1) {
    decisions.push(gate.observe({ level: 0, at: 100 + index * BLOCK, blockMs: BLOCK }));
  }
  assert.equal(decisions.some((item) => item.event === 'confirmed'), false);
  assert.equal(gate.state, 'idle');
});

test('two-block click (40 ms) does not confirm speech', () => {
  const gate = makeGate();
  const decisions = [];
  decisions.push(gate.observe({ level: 900, at: 100, blockMs: BLOCK }));
  decisions.push(gate.observe({ level: 900, at: 120, blockMs: BLOCK }));
  for (let index = 2; index < 20; index += 1) {
    decisions.push(gate.observe({ level: 0, at: 100 + index * BLOCK, blockMs: BLOCK }));
  }
  assert.equal(decisions.some((item) => item.event === 'confirmed'), false);
});

test('modulated speech confirms after about 120 ms', () => {
  const gate = makeGate();
  const decisions = [];
  [600, 900, 650, 850, 700, 950].forEach((level, index) => {
    decisions.push(gate.observe({ level, at: 100 + index * BLOCK, blockMs: BLOCK }));
  });
  const confirmed = decisions.find((item) => item.event === 'confirmed');
  assert.ok(confirmed, 'expected confirmation');
  assert.equal(confirmed.source, 'local');
  assert.ok(confirmed.latencyMs >= 90 && confirmed.latencyMs <= 140, `latency ${confirmed.latencyMs}`);
});

test('steady background noise is rejected and raises the floor', () => {
  const gate = makeGate();
  const decisions = [];
  for (let index = 0; index < 30; index += 1) {
    decisions.push(gate.observe({ level: 520, at: 100 + index * BLOCK, blockMs: BLOCK }));
  }
  assert.equal(decisions.some((item) => item.event === 'confirmed'), false);
  assert.ok(decisions.some((item) => item.event === 'rejected'));
  assert.ok(gate.noiseFloor > 300, `floor ${gate.noiseFloor}`);
});

test('quiet speech can confirm through provider activity', () => {
  const gate = makeGate();
  const decisions = [];
  decisions.push(gate.observe({ level: 400, at: 100, blockMs: BLOCK }));
  decisions.push(gate.providerStart(120));
  decisions.push(gate.observe({ level: 420, at: 140, blockMs: BLOCK }));
  decisions.push(gate.observe({ level: 410, at: 160, blockMs: BLOCK }));
  const confirmed = decisions.find((item) => item.event === 'confirmed');
  assert.ok(confirmed, 'expected provider confirmation');
  assert.match(confirmed.source, /provider/);
});

test('loud modulated visitor speech confirms during playback after about 320 ms', () => {
  const gate = makeGate();
  const levels = Array.from({ length: 18 }, (_, index) => [700, 1100, 750, 1000][index % 4]);
  const decisions = [];
  levels.forEach((level, index) => {
    decisions.push(gate.observe({ level, at: 100 + index * BLOCK, playbackActive: true, echoCancellation: true, blockMs: BLOCK }));
  });
  const confirmed = decisions.find((item) => item.event === 'confirmed');
  assert.ok(confirmed, 'expected playback confirmation');
  assert.equal(confirmed.source, 'local_playback');
  assert.ok(confirmed.latencyMs >= 300 && confirmed.latencyMs <= 380, `latency ${confirmed.latencyMs}`);
});

test('steady background during playback does not confirm', () => {
  const gate = makeGate();
  const decisions = [];
  for (let index = 0; index < 30; index += 1) {
    decisions.push(gate.observe({ level: 700, at: 100 + index * BLOCK, playbackActive: true, echoCancellation: true, blockMs: BLOCK }));
  }
  assert.equal(decisions.some((item) => item.event === 'confirmed'), false);
});

test('provider start confirms a candidate during playback', () => {
  const gate = makeGate();
  const decisions = [];
  decisions.push(gate.observe({ level: 700, at: 100, playbackActive: true, echoCancellation: true, blockMs: BLOCK }));
  decisions.push(gate.observe({ level: 850, at: 120, playbackActive: true, echoCancellation: true, blockMs: BLOCK }));
  decisions.push(gate.providerStart(140));
  decisions.push(gate.observe({ level: 900, at: 160, playbackActive: true, echoCancellation: true, blockMs: BLOCK }));
  const confirmed = decisions.find((item) => item.event === 'confirmed');
  assert.ok(confirmed, 'expected provider confirmation');
  assert.equal(confirmed.source, 'provider');
});

test('provider interruption without local evidence is not confirmed', () => {
  const gate = makeGate();
  gate.observe({ level: 200, at: 100, blockMs: BLOCK });
  const decision = gate.providerInterrupted(120);
  assert.equal(decision.event === 'confirmed', false);
  assert.equal(decision.confirmed, false);
});

test('provider interruption confirms a local candidate', () => {
  const gate = makeGate();
  gate.observe({ level: 800, at: 100, blockMs: BLOCK });
  const decision = gate.providerInterrupted(120);
  assert.equal(decision.event, 'confirmed');
  assert.equal(decision.source, 'provider_interrupted');
});

test('duplicate provider interruption after local confirmation is flagged', () => {
  const gate = makeGate();
  [600, 900, 650, 850, 700, 950].forEach((level, index) => {
    gate.observe({ level, at: 100 + index * BLOCK, blockMs: BLOCK });
  });
  assert.equal(gate.state, 'confirmed');
  const duplicate = gate.providerInterrupted(200);
  assert.equal(duplicate.event, null);
  assert.equal(duplicate.duplicate, true);
  assert.equal(gate.lastInterruptionAt, 200);
});

test('confirmed speech ends after the silence hangover', () => {
  const gate = makeGate();
  [600, 900, 650, 850, 700, 950].forEach((level, index) => {
    gate.observe({ level, at: 100 + index * BLOCK, blockMs: BLOCK });
  });
  assert.equal(gate.state, 'confirmed');
  const decisions = [];
  for (let index = 0; index < 30; index += 1) {
    decisions.push(gate.observe({ level: 0, at: 200 + index * BLOCK, blockMs: BLOCK }));
  }
  assert.ok(decisions.some((item) => item.event === 'end'));
  assert.equal(gate.state, 'idle');
});

test('no-echo playback requires stronger local evidence', () => {
  const gate = makeGate();
  const decisions = [];
  for (let index = 0; index < 30; index += 1) {
    const level = index % 2 === 0 ? 800 : 1000;
    decisions.push(gate.observe({ level, at: 100 + index * BLOCK, playbackActive: true, echoCancellation: false, blockMs: BLOCK }));
  }
  assert.equal(decisions.some((item) => item.event === 'confirmed'), false);
});
