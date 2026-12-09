import assert from 'node:assert/strict';
import test from 'node:test';
import { executePortfolioAction } from '../../src/ai-nour/portfolio-actions.js';
import { createCommandApi } from '../../src/app/commands.js';

const action = { type: 'navigate', section: 'projects', waitForTarget: 'section:projects' };
const context = { current: () => true, actionId: 'a', turnId: 't', deadline: 35 };
const fixture = () => ({
  ready: true, transition: { active: false }, route: { path: '/home' }, home: { deck: 'main' }
});

test('a visible shared carousel cannot turn BUSY on Home into verified Projects', async () => {
  const state = fixture();
  const api = createCommandApi({ isBusy: () => true, getPresentationTarget: () => ({ visible: true }) }, { getState: () => state });
  const result = await executePortfolioAction(api, action, context);
  assert.equal(result.status, 'failed');
  assert.equal(result.reason, 'BUSY');
  assert.equal(result.actualRoute, '/home');
});

test('route alone is insufficient; the rendered deck and target must agree', async () => {
  let state = fixture();
  const adapter = {
    navigateTo: () => { state = { ...state, route: { path: '/projects' } }; },
    getPresentationTarget: () => ({ visible: true })
  };
  const api = createCommandApi(adapter, { getState: () => state });
  assert.equal((await executePortfolioAction(api, action, context)).reason, 'VIEW_NOT_VERIFIED');
  state = { ...state, home: { deck: 'projects' } };
  assert.equal((await executePortfolioAction(api, action, context)).status, 'verified');
});

test('a newer visitor view cancels a still-resolving action', async () => {
  const state = fixture();
  let current = true;
  const api = createCommandApi({
    navigateTo: () => { current = false; },
    getPresentationTarget: () => ({ visible: true })
  }, { getState: () => state });
  const result = await executePortfolioAction(api, action, { ...context, current: () => current });
  assert.equal(result.status, 'cancelled');
});
