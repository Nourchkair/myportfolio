import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContextDelta } from '../../src/ai-nour/context-delta.js';

const now = 1_800_000_000_000;

function context(overrides = {}) {
  return {
    section: 'projects',
    route: '/projects/communications/flow/voice',
    project: {
      id: 'communications',
      title: 'AI Customer Communications',
      view: 'flow',
      nodeId: 'voice',
      nodeTitle: 'AI voice agent'
    },
    chapter: null,
    presentation: { active: true, nodeId: 'voice', stepIndex: 3, totalSteps: 9, paused: false },
    interaction: {
      selection: null,
      recent: [
        { type: 'hover', targetId: 'flow-node:communications:voice', label: 'AI voice agent', at: now - 200 },
        { type: 'click', targetId: 'flow-node:communications:sms', label: 'AI SMS agent', at: now - 5_000 }
      ]
    },
    navigationSource: 'visitor',
    now,
    ...overrides
  };
}

test('context delta is compact and never repeats the system instruction', () => {
  const delta = buildContextDelta(context());
  assert.match(delta.text, /^\[Context — silent; do not answer\]/);
  assert.match(delta.text, /flow-node:communications:voice/);
  assert.match(delta.text, /project AI Customer Communications \(communications\)/);
  assert.match(delta.text, /presentation 3\/9 at voice/);
  assert.doesNotMatch(delta.text, /CORE IDENTITY|PORTFOLIO KNOWLEDGE|Visible targets:/);
  assert.ok(delta.text.length < 700, `delta was ${delta.text.length} chars`);
  assert.equal(delta.signature, delta.text);
});

test('a selection is first and remains the primary referent', () => {
  const delta = buildContextDelta(context({
    interaction: {
      selection: {
        text: '  Enable customers to interact with an AI-powered voice receptionist capable of understanding inquiries  ',
        targetId: 'flow-node:communications:voice',
        label: 'AI voice agent',
        at: now - 1_000
      },
      recent: [
        { type: 'selection', targetId: 'flow-node:communications:voice', label: 'Enable customers', at: now - 1_000 },
        { type: 'click', targetId: 'flow-node:communications:sms', label: 'AI SMS agent', at: now - 2_000 }
      ]
    }
  }));
  const lines = delta.text.split('\n');
  assert.match(lines[1], /^selection: "Enable customers to interact/);
  assert.match(lines[2], /^click: flow-node:communications:sms/);
  assert.ok(!delta.text.includes('  Enable'));
});

test('only the latest meaningful interaction is included and stale interactions are ignored', () => {
  const delta = buildContextDelta(context());
  assert.match(delta.text, /hover: flow-node:communications:voice/);
  assert.doesNotMatch(delta.text, /click: flow-node:communications:sms/);

  const stale = buildContextDelta(context({
    interaction: {
      selection: null,
      recent: [{ type: 'hover', targetId: 'flow-node:communications:voice', label: 'AI voice agent', at: now - 130_000 }]
    }
  }));
  assert.doesNotMatch(stale.text, /hover:/);
});

test('a description is carried for click/focus but not for passive hover', () => {
  const hover = buildContextDelta(context({
    interaction: {
      selection: null,
      recent: [{ type: 'hover', targetId: 'flow-node:communications:voice', label: 'AI voice agent', description: 'Handles routine phone calls.', at: now - 100 }]
    }
  }));
  assert.doesNotMatch(hover.text, /about:/);
  const click = buildContextDelta(context({
    interaction: {
      selection: null,
      recent: [{ type: 'click', targetId: 'flow-node:communications:voice', label: 'AI voice agent', description: 'Handles routine phone calls.', at: now - 100 }]
    }
  }));
  assert.match(click.text, /about: Handles routine phone calls\./);
});

test('unchanged semantic state produces the same signature', () => {
  const first = buildContextDelta(context({ now }));
  const second = buildContextDelta(context({ now: now + 2_000 }));
  assert.equal(first.signature, second.signature);
});
