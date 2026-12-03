import assert from 'node:assert/strict';
import test from 'node:test';
import { visualIntent } from '../src/tools/visual-intent.js';

test('bilingual substantive questions choose registered project and journey evidence', () => {
  for (const [id, en, fr] of [
    ['acquisition', 'How does Customer Acquisition work?', 'Comment fonctionne l’acquisition des clients ?'],
    ['h2ops', 'What makes Dispatch interesting?', 'Pourquoi Dispatch est intéressant ?'],
    ['communications', 'How does AI Customer Communications work?', 'Comment fonctionnent les communications avec les clients ?'],
    ['knowledge', 'Why is B.R.A.I.N. interesting?', 'Pourquoi B.R.A.I.N. est intéressant ?'],
    ['safiy', 'How does Safiy-Agent work?', 'Comment fonctionne Safiy-Agent ?']
  ]) {
    for (const question of [en, fr]) {
      const plan = visualIntent(question);
      assert.equal(plan.mode, 'navigation', question);
      assert.equal(plan.actions[0].projectId, id);
      const targetId = `project-overview:${id}:challenges`;
      const visiblePlan = visualIntent(question, { projectId: id, targets: [{ id: targetId, visible: true }] });
      assert.equal(visiblePlan.mode, 'emphasis');
      assert.deepEqual(visiblePlan.actions[0].targetIds, [targetId]);
    }
  }
  for (const query of ['What experience does Nour have in sales?', 'Quelle expérience Nour a-t-il en vente ?']) {
    assert.equal(visualIntent(query).actions[0].chapterId, 'sales');
  }
});

test('ordinary conversation, ambiguous context and opt-out do not navigate', () => {
  for (const query of ['Hello', 'Bonjour', 'What is Nour’s name?', 'What is Dispatch?', 'Comment ça fonctionne ?', 'How do Dispatch and Safiy work?']) {
    assert.equal(visualIntent(query).mode, 'conversation', query);
  }
  assert.equal(visualIntent('Explain Dispatch, but don’t navigate').noEffects, true);
  assert.equal(visualIntent('Expliquez Dispatch sans naviguer').noEffects, true);
  assert.equal(visualIntent('Explain Safiy-Agent step by step').mode, 'presentation');
  const id = 'flow-node:communications:sms';
  const context = { interaction: { selection: { targetId: id }, hover: { targetId: 'project:h2ops' } }, targets: [{ id, visible: true }] };
  assert.equal(visualIntent('Comment ça fonctionne ?', context).actions[0].targetId, id);
});
