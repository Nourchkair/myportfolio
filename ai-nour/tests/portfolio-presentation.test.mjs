import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPortfolioPresentation, presentationControlFor, prioritizePresentationSteps
} from '../../src/ai-nour/portfolio-presentation.js';
import { presentationContactChoice, presentationNextSteps } from '../../src/ai-nour/presentation-copy.js';

test('flagship introduction is concise and walkthroughs use registered workflow nodes', () => {
  assert.ok(createPortfolioPresentation({ scope: 'intro', interest: 'sales results' }).length <= 4);
  for (const locale of ['en', 'fr']) {
    const steps = createPortfolioPresentation({ locale, scope: 'project:safiy' });
    const workflow = steps.filter((step) => step.navigation?.type === 'openProjectFlow');
    assert.ok(workflow.length > 0);
    assert.ok(workflow.every((step) => step.targetId.startsWith('flow-node:safiy:') && step.facts));
  }
});

test('presentation interests and explicit bilingual controls are distinguished from questions', () => {
  const steps = createPortfolioPresentation({ scope: 'project:safiy' });
  assert.match(prioritizePresentationSteps(steps, 'technical architecture')[0].id, /what|^flow-node:/);
  assert.match(prioritizePresentationSteps(steps, 'his individual contribution')[0].id, /contribution$/);
  assert.equal(presentationControlFor('Arrêter la présentation.'), 'end');
  assert.equal(presentationControlFor('Can you continue explaining this step?'), null);
});

test('closing offers leave the next step to the visitor', () => {
  assert.doesNotMatch(presentationNextSteps('en', false), /call|draft/);
  assert.match(presentationNextSteps('en', true), /request a quick call/);
  assert.match(presentationNextSteps('fr', true), /préparer un message/);
  assert.equal(presentationContactChoice('Yes'), null);
  assert.equal(presentationContactChoice('A quick call.'), 'booking');
  assert.equal(presentationContactChoice('Un message'), 'inquiry');
});
