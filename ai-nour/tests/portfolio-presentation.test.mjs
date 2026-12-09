import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPortfolioPresentation, personalizePresentation, portfolioRecap, presentationControlFor, prioritizePresentationSteps,
  projectConnection, shortPortfolioPresentation
} from '../../src/ai-nour/portfolio-presentation.js';
import { rankPresentationProjects } from '../../src/ai-nour/project-fit.js';
import { presentationAudience, presentationCheckIn, presentationContactChoice, presentationNextSteps } from '../../src/ai-nour/presentation-copy.js';
import { narrationQuotes } from '../../src/ai-nour/narration-cues.js';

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

test('short tours and check-ins leave time for the visitor’s agenda', () => {
  for (const locale of ['en', 'fr']) {
    const brief = shortPortfolioPresentation(createPortfolioPresentation({ locale }), 'all');
    assert.equal(brief.length, 7);
    assert.equal(brief[0].id, 'me:intro');
    assert.ok(brief.some(({ id }) => id === 'journey:commercial'));
    assert.equal(brief.at(-1).navigation.route, '/projects/acquisition/flow');
    const project = createPortfolioPresentation({ locale, scope: 'project:h2ops' });
    const projectTour = shortPortfolioPresentation(project, 'project:h2ops');
    assert.equal(projectTour.at(-1).navigation.route, '/projects/h2ops/flow');
    assert.ok(projectTour.every((step) => !step.navigation?.nodeId));
    assert.ok(shortPortfolioPresentation(project, 'project:h2ops', { walkthrough: true })
      .some((step) => step.navigation?.nodeId));
  }
  const hiring = presentationAudience('We’re hiring a sales lead.');
  const business = presentationAudience('C’est pour notre entreprise.');
  assert.match(presentationCheckIn(1, 7, 'en', hiring), /hire for this role/);
  assert.match(presentationCheckIn(1, 7, 'fr', business), /problème.*entreprise/);
  assert.notEqual(presentationCheckIn(1, 7, 'en', hiring), presentationCheckIn(4, 7, 'en', hiring));
  assert.deepEqual(narrationQuotes('He sold more than four hundred thousand dollars.').slice(0, 1), ['over $400,000 individually']);
  assert.ok(narrationQuotes('He coached more than ten sales associates.').includes('more than ten associates'));
});

test('a check-in can change the case study without revisiting completed stops or making the tour longer', () => {
  const source = createPortfolioPresentation();
  const initial = shortPortfolioPresentation(source, 'all');
  assert.deepEqual(rankPresentationProjects('I care about client discovery for this sales role.'), ['acquisition']);
  assert.deepEqual(rankPresentationProjects('Pas la vente, plutôt la coordination des sous-traitants.'), ['h2ops']);
  assert.deepEqual(rankPresentationProjects('Meeting notes and privacy are important.'), ['safiy']);
  assert.deepEqual(rankPresentationProjects('Can you keep going?'), []);
  const adapted = personalizePresentation(initial, source, ['h2ops'], 2);
  assert.equal(adapted.length, initial.length);
  assert.deepEqual(adapted.slice(0, 2), initial.slice(0, 2));
  assert.deepEqual(adapted.slice(2, 5).map(({ id }) => id),
    ['project:h2ops:what', 'project:h2ops:contribution', 'project:h2ops:flow']);
  assert.equal(personalizePresentation(adapted, source, ['safiy'], 3), adapted);
  assert.equal(shortPortfolioPresentation(source, 'all', { caseStudyIds: ['safiy'] })[2].projectId, 'safiy');
});

test('broad interests rank complementary projects, while specific capabilities change the lead', () => {
  assert.ok(rankPresentationProjects('I’m interested in AI automation and consulting.').length >= 2);
  const internal = rankPresentationProjects('We want internal business automation.');
  assert.deepEqual(internal, ['knowledge', 'safiy']);
  assert.deepEqual(rankPresentationProjects('Nous voulons automatiser les processus internes.'), internal);
  assert.equal(rankPresentationProjects('AI automation for customer support and appointment scheduling.')[0], 'communications');
  assert.equal(rankPresentationProjects('Not Dispatch, but internal operations automation.').includes('h2ops'), false);

  const source = createPortfolioPresentation();
  const tour = shortPortfolioPresentation(source, 'all', { caseStudyIds: internal });
  assert.equal(tour.length, 7);
  assert.deepEqual(tour.filter(({ projectId }) => projectId).map(({ id }) => id), [
    'project:knowledge:what', 'project:knowledge:contribution', 'project:knowledge:flow', 'project:safiy:what'
  ]);
});

test('the recap links only to presented work and the related case explains its distinct use', () => {
  const sourceSteps = createPortfolioPresentation({ locale: 'en' });
  const tour = { sourceSteps, locale: 'en', caseStudyIds: ['knowledge', 'safiy'],
    priority: 'Internal business automation', presented: new Set(['me:intro']) };
  const safiy = sourceSteps.find(({ id }) => id === 'project:safiy:what');
  assert.equal(portfolioRecap(tour).links[0].route, '/me');
  assert.doesNotMatch(projectConnection(tour, safiy), /B\.R\.A\.I\.N\./);
  tour.presented.add('project:knowledge:what');
  assert.match(projectConnection(tour, safiy), /B\.R\.A\.I\.N\..*shared company knowledge.*Safiy(?:-Agent)?.*meeting context/);
  const recap = portfolioRecap(tour);
  assert.match(recap.content, /Your priority: “Internal business automation”/);
  assert.match(recap.content, /Nour worked on the knowledge structure/);
  assert.deepEqual(recap.links.map(({ route }) => route), ['/projects/knowledge', '/projects/knowledge/flow']);
});
