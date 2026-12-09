import test from 'node:test';
import assert from 'node:assert/strict';
import { createReceptionistController } from '../../src/ai-nour/receptionist-ui.js';

test('appointment recovery cannot be opened until effective server capability is available', () => {
  const calls = [];
  const controller = createReceptionistController({
    root: { addEventListener() {} },
    api: async (...args) => { calls.push(args); return {}; },
    getSessionId: () => 'synthetic-session',
    getLocale: () => 'en',
    getCapabilities: () => ({ appointmentRecoveryAvailable: false }),
    idFactory: () => 'synthetic-request'
  });
  assert.equal(controller.startRecovery(), false);
  assert.equal(controller.open('manage', { startRecovery: true }), false);
  assert.deepEqual(calls, []);
});
