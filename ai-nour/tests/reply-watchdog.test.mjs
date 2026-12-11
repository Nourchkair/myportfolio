import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplyWatchdog } from '../../src/ai-nour/reply-watchdog.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('the slow stage fires once and the missed stage only after the hard deadline', async () => {
  const events = [];
  const watchdog = createReplyWatchdog({
    slowMs: 10,
    missedMs: 40,
    onSlow: () => events.push('slow'),
    onMissed: () => events.push('missed')
  });
  watchdog.start();
  await wait(25);
  assert.deepEqual(events, ['slow']);
  await wait(30);
  assert.deepEqual(events, ['slow', 'missed']);
  assert.equal(watchdog.active, false);
});

test('stopping on a real response prevents both later stages', async () => {
  const events = [];
  const watchdog = createReplyWatchdog({
    slowMs: 10,
    missedMs: 30,
    onSlow: () => events.push('slow'),
    onMissed: () => events.push('missed')
  });
  watchdog.start();
  await wait(15);
  watchdog.stop();
  await wait(30);
  assert.deepEqual(events, ['slow']);
  assert.equal(watchdog.active, false);
});

test('restarting replaces the previous timers', async () => {
  const events = [];
  const watchdog = createReplyWatchdog({
    slowMs: 15,
    missedMs: 35,
    onSlow: () => events.push('slow'),
    onMissed: () => events.push('missed')
  });
  watchdog.start();
  await wait(5);
  watchdog.start();
  await wait(45);
  assert.equal(events.at(-1), 'missed');
  assert.ok(events.includes('slow'));
  assert.equal(events.filter((event) => event === 'missed').length, 1);
});
