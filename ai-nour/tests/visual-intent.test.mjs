import assert from 'node:assert/strict';
import test from 'node:test';
import { visualIntent } from '../src/tools/visual-intent.js';
import { planPortfolioEvidence } from '../../src/ai-nour/visual-evidence.js';

test('a shared evidence policy classifies consultant, contribution, and technical questions in both languages', () => {
  for (const [question, context, action] of [
    ['What makes Nour a good AI consultant?', {}, 'openSection'],
    ['Can you walk me through your portfolio?', { live: true }, 'presentPortfolio'],
    ['Raconte-moi votre parcours professionnel en visite guidée.', { live: true }, 'presentPortfolio'],
    ['Comment a-t-il aidé les entreprises ?', {}, 'openSection'],
    ['Which project demonstrates his technical capabilities?', {}, 'openProject'],
    ['Quel projet démontre ses capacités techniques et son architecture ?', {}, 'openProject'],
    ['What exactly was his contribution?', { projectId: 'h2ops', targets: [{ id: 'project-contribution:h2ops', visible: true }] }, 'highlightElement']
  ]) {
    const client = planPortfolioEvidence(question, context, (type, args) => ({ ok: true, action: { type, ...args } }));
    assert.equal(client.actions[0].type, action);
    assert.equal(visualIntent(question, context).mode, client.mode);
  }
});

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
      if (id === 'h2ops' || id === 'knowledge') {
        assert.equal(visiblePlan.mode, 'emphasis');
        assert.deepEqual(visiblePlan.actions[0].targetIds, [targetId]);
      } else {
        assert.equal(visiblePlan.actions[0].type, 'openProjectFlow');
      }
    }
  }
  for (const query of ['What experience does Nour have in sales?', 'Quelle expérience Nour a-t-il en vente ?']) {
    assert.equal(visualIntent(query).actions[0].chapterId, 'sales');
  }
});

test('ordinary conversation, ambiguous context and opt-out do not navigate', () => {
  for (const query of ['Hello', 'Bonjour', 'What is Nour’s name?', 'Comment ça fonctionne ?', 'How do Dispatch and Safiy work?']) {
    assert.equal(visualIntent(query).mode, 'conversation', query);
  }
  assert.equal(visualIntent('Explain Dispatch, but don’t navigate').noEffects, true);
  assert.equal(visualIntent('Expliquez Dispatch sans naviguer').noEffects, true);
  assert.equal(visualIntent('Explain Safiy-Agent step by step').mode, 'presentation');
  assert.equal(visualIntent('Can you walk me through your portfolio?').mode, 'presentation');
  const id = 'flow-node:communications:sms';
  const context = { interaction: { selection: { targetId: id }, hover: { targetId: 'project:h2ops' } }, targets: [{ id, visible: true }] };
  assert.equal(visualIntent('Comment ça fonctionne ?', context).actions[0].targetId, id);
});

test('introductions, project lists, background and contact use registered destinations', () => {
  for (const [question, section] of [
    ['Who is Nour?', 'me'], ['Parlez-moi de Nour', 'me'],
    ['Can you show me some of his projects?', 'projects'], ['Quels projets a-t-il réalisés ?', 'projects'],
    ['What is his professional background?', 'journey'], ['Quel est son parcours professionnel ?', 'journey'],
    ['How can I contact him?', 'contact'], ['Comment joindre Nour ?', 'contact']
  ]) assert.equal(visualIntent(question).actions?.[0]?.section, section, question);
  assert.equal(visualIntent('Walk me through Dispatch').mode, 'presentation');
});

test('bilingual intent regression matrix covers 200 inputs, including no-move and no-visual turns', () => {
  const cases = [
    ['Tell me about Nour', 'Parlez-moi de Nour', 'me'],
    ['Who is Nour', 'Qui est Nour', 'me'],
    ['What should I know about him', 'Présentez-moi Nour', 'me'],
    ['What is his professional background', 'Quel est son parcours professionnel', 'journey'],
    ['Describe his career experience', 'Décrivez son expérience professionnelle', 'journey'],
    ['What projects has he worked on', 'Quels projets a-t-il réalisés', 'projects'],
    ['Show me his selected work', 'Montrez-moi ses projets', 'projects'],
    ['How can I contact him', 'Comment joindre Nour', 'contact'],
    ['Where can I reach him', 'Où sont ses coordonnées', 'contact'],
    ['How does Nour think', 'Quelle est sa manière de réfléchir', 'brain'],
    ['How does Safiy work', 'Comment fonctionne Safiy', 'openProjectFlow'],
    ['Walk me through Dispatch', 'Expliquez Dispatch étape par étape', 'presentation'],
    ['Can you give me a portfolio tour', 'Fais-moi visiter le portfolio', 'presentation'],
    ['His experience in sales', 'Son expérience en vente', 'openJourneyChapter'],
    ['Hello', 'Bonjour', 'conversation'],
    ['Thanks for that', 'Merci beaucoup', 'conversation'],
    ['What is the weather in Toronto', 'Quelle heure est-il', 'conversation'],
    ['How does this work', 'Comment ça fonctionne', 'conversation'],
    ['Show me Projects, but don’t move the page', 'Expliquez Safiy sans naviguer', 'restricted'],
    ['I want to browse independently', 'Restez ici et expliquez Dispatch', 'restricted']
  ];
  const endings = ['?', '.', ' !', ' …', ''];
  let count = 0;
  for (const [en, fr, expected] of cases) {
    for (const query of [en, fr]) {
      for (const ending of endings) {
        const input = query + ending;
        const guide = visualIntent(input);
        const actual = guide.noEffects ? 'restricted' : guide.mode === 'navigation'
          ? guide.actions[0].section || guide.actions[0].type : guide.mode;
        assert.equal(actual, expected, input);
        count++;
      }
    }
  }
  assert.equal(count, 200);
});
