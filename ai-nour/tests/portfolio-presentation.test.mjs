import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPortfolioPresentation, fullPortfolioPresentation, leanPortfolioPresentation, personalizePresentation, portfolioPresentationForScope, portfolioRecap,
  presentationCheckInFor, presentationCheckInCount, presentationControlFor, prioritizePresentationSteps, projectConnection, shortPortfolioPresentation
} from '../../src/ai-nour/portfolio-presentation.js';
import { presentationProjectPreferences, rankPresentationProjects } from '../../src/ai-nour/project-fit.js';
import { presentationAudience, presentationCheckIn, presentationContactChoice, presentationIntakeQuestion, presentationNextSteps } from '../../src/ai-nour/presentation-copy.js';
import { narrationQuotes } from '../../src/ai-nour/narration-cues.js';
import { estimatePresentationDuration } from '../../src/ai-nour/presentation-estimates.js';
import { localizedProjects } from '../../src/i18n/content.js';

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

test('named scopes are complete, highlights are explicit, and check-ins leave time for the visitor', () => {
  for (const locale of ['en', 'fr']) {
    const source = createPortfolioPresentation({ locale });
    const complete = portfolioPresentationForScope(source, 'all');
    assert.equal(complete.length, 42);
    assert.equal(complete.at(-1).id, 'contact');
    assert.equal(complete.at(-1).section, 'contact');
    assert.deepEqual(complete.filter(({ id }) => id.startsWith('journey:')).map(({ id }) => id.split(':')[1]),
      ['entry', 'sales', 'commercial', 'education', 'technology', 'direction']);
    assert.deepEqual([...new Set(complete.filter(({ projectId }) => projectId).map(({ projectId }) => projectId))],
      ['acquisition', 'h2ops', 'communications', 'knowledge', 'safiy', 'nupa']);
    assert.equal(createPortfolioPresentation({ locale, scope: 'personalized' }).length, 36);
    for (const projectId of ['acquisition', 'h2ops', 'communications', 'knowledge', 'safiy', 'nupa']) {
      assert.ok(complete.some(({ id }) => id === `project:${projectId}:flow`), `${locale} includes ${projectId} workflow`);
      assert.deepEqual(complete.filter(({ projectId: id }) => id === projectId).map(({ id }) => id),
        [`project:${projectId}:what`, `project:${projectId}:challenges`, `project:${projectId}:contribution`,
          `project:${projectId}:value`, `project:${projectId}:flow`], `${locale} keeps each project on the overview until its workflow`);
      const sourceProject = localizedProjects(locale).find(({ id }) => id === projectId);
      for (const key of ['challenges', 'value']) {
        const expected = sourceProject.overview[key];
        assert.equal(complete.find(({ id }) => id === `project:${projectId}:${key}`).facts,
          (Array.isArray(expected) ? expected : [expected]).filter(Boolean).join(' '),
          `${locale} keeps every ${key} detail for ${projectId}`);
      }
    }
    const projects = portfolioPresentationForScope(createPortfolioPresentation({ locale, scope: 'projects' }), 'projects');
    assert.equal(projects.length, 31);
    assert.deepEqual([...new Set(projects.filter(({ projectId }) => projectId).map(({ projectId }) => projectId))],
      ['acquisition', 'h2ops', 'communications', 'knowledge', 'safiy', 'nupa']);
    assert.equal(createPortfolioPresentation({ locale, scope: 'career' }).length, 7);
    assert.equal(createPortfolioPresentation({ locale, scope: 'journey' }).length, 6);
    const personalized = portfolioPresentationForScope(source, 'personalized', {
      interest: 'field service and contractor dispatch', caseStudyIds: ['h2ops']
    });
    assert.ok(personalized.length < complete.length);
    assert.ok(personalized.some(({ id }) => id === 'project:h2ops:flow'));
    assert.equal(personalized.some(({ projectId }) => projectId && projectId !== 'h2ops'), false);
    assert.equal(portfolioPresentationForScope(source, 'personalized').length, 7,
      'without a clear fit, personalized exploration starts with the explicit highlight itinerary');

    const highlights = portfolioPresentationForScope(source, 'highlights');
    assert.equal(highlights.length, 7);
    assert.equal(highlights[0].id, 'me:intro');
    assert.ok(highlights.some(({ id }) => id === 'journey:commercial'));
    assert.equal(highlights.at(-1).navigation.route, '/projects/acquisition/flow');
    assert.deepEqual(shortPortfolioPresentation(source, 'all'), complete);
    const project = createPortfolioPresentation({ locale, scope: 'project:h2ops' });
    const projectTour = portfolioPresentationForScope(project, 'project:h2ops');
    assert.equal(projectTour.at(-1).navigation.route, '/projects/h2ops/flow');
    assert.ok(projectTour.every((step) => !step.navigation?.nodeId));
    const walkthrough = portfolioPresentationForScope(project, 'project:h2ops', { walkthrough: true });
    assert.deepEqual(walkthrough.filter((step) => step.navigation?.nodeId).map(({ id }) => id),
      project.filter((step) => step.navigation?.nodeId).map(({ id }) => id));
    assert.deepEqual(walkthrough.slice(0, 4).map(({ id }) => id), [
      'project:h2ops:what', 'project:h2ops:challenges', 'project:h2ops:contribution', 'project:h2ops:value'
    ]);
  }
  const hiring = presentationAudience('We’re hiring a sales lead.');
  const business = presentationAudience('C’est pour notre entreprise.');
  assert.match(presentationCheckIn('focus', 'en', hiring).text, /own in the first few months/);
  assert.match(presentationCheckIn('focus', 'fr', business).text, /corriger en premier/);
  assert.notEqual(presentationCheckIn('focus', 'en', hiring).text,
    presentationCheckIn('background', 'en', hiring).text);
  assert.deepEqual(narrationQuotes('He sold more than four hundred thousand dollars.').slice(0, 1), ['over $400,000 individually']);
  assert.ok(narrationQuotes('He coached more than ten sales associates.').includes('more than ten associates'));
});

test('check-ins cover clarity, depth and pace at six section boundaries', () => {
  for (const locale of ['en', 'fr']) {
    const tour = fullPortfolioPresentation(createPortfolioPresentation({ locale }));
    const checkIns = tour.map((_, index) => presentationCheckInFor(tour, index, locale, null))
      .filter(Boolean);
    assert.deepEqual(checkIns.map(({ stage }) => stage), ['profile', 'background', 'selected', 'depth', 'clarity', 'pace']);
    assert.ok(checkIns.every(({ text }) => text.length > 40));
    assert.ok(checkIns.every(({ replies }) => replies.length >= 3));
    for (const { stage } of checkIns) {
      const at = tour.findIndex((_, index) => presentationCheckInFor(tour, index, locale, null)?.stage === stage);
      assert.notEqual(tour[at].section, tour[at + 1].section, `${locale} ${stage} sits at a section boundary`);
    }
  }
  assert.equal(presentationCheckInFor(fullPortfolioPresentation(createPortfolioPresentation()), 12, 'en', null), null,
    'no check-in interrupts a project overview');
  const focused = presentationCheckIn('focus', 'en', null, 'consulting');
  assert.match(focused.text, /fix first/);
  assert.match(presentationCheckIn('focus', 'fr', null, 'ai').text, /système d’IA/);
});

test('two opening intake questions adapt to the selected emphasis before the tour', () => {
  for (const [focusKey, firstQuestion, secondQuestion] of [
    ['balanced', /what brings you here/i, /most useful/i],
    ['hiring', /own in the first few months/i, /success look like/i],
    ['consulting', /fix first/i, /good outcome/i],
    ['ai', /AI system change/i, /biggest constraint/i],
    ['projects', /delivered/i, /decisions behind/i],
    ['sales', /improve first/i, /good look like/i]
  ]) {
    const first = presentationIntakeQuestion(0, 'en', null, focusKey);
    const second = presentationIntakeQuestion(1, 'en', null, focusKey);
    assert.match(first.text, firstQuestion, focusKey);
    assert.match(second.text, secondQuestion, focusKey);
    assert.ok(first.replies.length >= 3 && second.replies.length >= 3);
    assert.equal(presentationIntakeQuestion(2, 'en', null, focusKey), null);
  }
  assert.match(presentationIntakeQuestion(1, 'fr', null, 'hiring').text, /réussite/);
});

test('a check-in reorders upcoming complete-project groups without revisiting completed stops', () => {
  const source = createPortfolioPresentation();
  const initial = portfolioPresentationForScope(source, 'all');
  assert.deepEqual(rankPresentationProjects('I care about client discovery for this sales role.'), ['acquisition']);
  assert.deepEqual(rankPresentationProjects('Pas la vente, plutôt la coordination des sous-traitants.'), ['h2ops']);
  assert.deepEqual(rankPresentationProjects('Meeting notes and privacy are important.'), ['safiy']);
  assert.deepEqual(rankPresentationProjects('Can you keep going?'), []);
  const acquisitionEnd = initial.findLastIndex(({ projectId }) => projectId === 'acquisition');
  const adapted = personalizePresentation(initial, source, ['safiy'], acquisitionEnd + 1);
  assert.equal(adapted.length, initial.length);
  assert.deepEqual(adapted.slice(0, acquisitionEnd + 1), initial.slice(0, acquisitionEnd + 1));
  assert.deepEqual([...new Set(adapted.slice(acquisitionEnd + 1).filter(({ projectId }) => projectId)
    .map(({ projectId }) => projectId))], ['safiy', 'h2ops', 'communications', 'knowledge', 'nupa']);
  assert.equal(adapted.find(({ projectId }) => projectId === 'safiy').id, 'project:safiy:what');
  assert.equal(portfolioPresentationForScope(source, 'all', { caseStudyIds: ['safiy'] })
    .find(({ projectId }) => projectId === 'safiy').id, 'project:safiy:what');

  const preferences = presentationProjectPreferences('Not Dispatch, but internal operations automation.');
  assert.deepEqual(preferences.excludedProjectIds, ['h2ops']);
  const withoutH2Ops = personalizePresentation(initial, source, [], 2, { excludedProjectIds: ['h2ops'] });
  assert.deepEqual(withoutH2Ops.slice(0, 2), initial.slice(0, 2));
  assert.equal(withoutH2Ops.some(({ projectId }) => projectId === 'h2ops'), false);
  assert.equal(withoutH2Ops.some(({ projectId }) => projectId === 'safiy'), true);
});

test('a new project interest becomes the next complete stop without shortening the full itinerary', () => {
  const source = createPortfolioPresentation();
  const initial = portfolioPresentationForScope(source, 'all');
  const completed = 1;
  const adapted = personalizePresentation(initial, source, ['knowledge', 'safiy'], completed,
    { prioritizeRequested: true });

  assert.equal(adapted.length, initial.length);
  assert.deepEqual(adapted.slice(0, completed), initial.slice(0, completed));
  assert.equal(adapted[completed].id, 'project:knowledge:what');
  assert.deepEqual([...new Set(adapted.slice(completed).filter(({ projectId }) => projectId)
    .map(({ projectId }) => projectId))], ['knowledge', 'safiy', 'acquisition', 'h2ops', 'communications', 'nupa']);
  assert.deepEqual(new Set(adapted.map(({ id }) => id)), new Set(initial.map(({ id }) => id)));
});

test('broad interests rank complementary projects, while specific capabilities change the lead', () => {
  assert.ok(rankPresentationProjects('I’m interested in AI automation and consulting.').length >= 2);
  const internal = rankPresentationProjects('We want internal business automation.');
  assert.deepEqual(internal, ['knowledge', 'safiy']);
  assert.deepEqual(rankPresentationProjects('Nous voulons automatiser les processus internes.'), internal);
  assert.equal(rankPresentationProjects('AI automation for customer support and appointment scheduling.')[0], 'communications');
  assert.equal(rankPresentationProjects('Not Dispatch, but internal operations automation.').includes('h2ops'), false);

  const source = createPortfolioPresentation();
  const tour = portfolioPresentationForScope(source, 'highlights', { caseStudyIds: internal });
  assert.equal(tour.length, 7);
  assert.deepEqual(tour.filter(({ projectId }) => projectId).map(({ id }) => id), [
    'project:knowledge:what', 'project:knowledge:contribution', 'project:knowledge:flow'
  ]);
});

test('the recap links only to presented work and the related case explains its distinct use', () => {
  const sourceSteps = createPortfolioPresentation({ locale: 'en' });
  const tour = { sourceSteps, locale: 'en', caseStudyIds: ['knowledge', 'safiy'],
    interestTags: new Set(['business systems']), priority: 'Internal business automation',
    presented: new Set(['me:intro']), excludedProjectIds: new Set() };
  const safiy = sourceSteps.find(({ id }) => id === 'project:safiy:what');
  assert.equal(portfolioRecap(tour).links[0].route, '/me');
  assert.doesNotMatch(projectConnection(tour, safiy), /B\.R\.A\.I\.N\./);
  tour.presented.add('project:knowledge:what');
  assert.match(projectConnection(tour, safiy), /B\.R\.A\.I\.N\..*shared company knowledge.*Safiy(?:-Agent)?.*meeting context/);
  const recap = portfolioRecap(tour);
  assert.match(recap.content, /Interests you explicitly mentioned: business systems/);
  assert.equal(recap.handoverType, 'consulting');
  assert.match(recap.handoverSummary, /business systems/);
  assert.doesNotMatch(recap.handoverSummary, /Limitations:/);
  assert.match(recap.content, /Content covered:\n• Nour’s background/);
  assert.match(recap.content, /Additional recommendations \(not covered in this visit\)/);
  assert.doesNotMatch(recap.content, /Internal business automation/);
  assert.ok(recap.links.some(({ route }) => route === '/projects/knowledge'));
  assert.ok(recap.links.some(({ route, label }) => route === '/projects/safiy' && label.startsWith('Explore next')));
  assert.ok(recap.links.some(({ href }) => href === 'assets/Nour_Chkair-Resume.pdf'));
  tour.excludedProjectIds.add('h2ops');
  assert.match(portfolioRecap(tour).content, /Not covered at your request: H2Ops Dispatch/);

  tour.presented.add('project:h2ops:what');
  assert.match(portfolioRecap(tour).content, /Remaining sections for H2Ops Dispatch skipped at your request/);
  for (const id of ['project:h2ops:challenges', 'project:h2ops:contribution', 'project:h2ops:value', 'project:h2ops:flow']) {
    tour.presented.add(id);
  }
  assert.doesNotMatch(portfolioRecap(tour).content, /Not covered at your request: H2Ops Dispatch|Remaining sections for H2Ops Dispatch skipped/);
});

test('the full portfolio presentation keeps every section and personalizes order without omission', () => {
  const source = createPortfolioPresentation();
  const full = fullPortfolioPresentation(source, {
    focus: 'applied AI automation', caseStudyIds: ['knowledge', 'safiy']
  });
  assert.equal(full.length, 42);
  assert.deepEqual([...new Set(full.map(({ section }) => section))],
    ['profile', 'journey', 'projects', 'project:knowledge', 'project:safiy', 'project:acquisition', 'project:h2ops', 'project:communications', 'project:nupa', 'contact']);
  assert.equal(full[0].id, 'me:intro');
  assert.equal(full.at(-1).id, 'contact');
  assert.deepEqual([...new Set(full.filter(({ projectId }) => projectId).map(({ projectId }) => projectId))],
    ['knowledge', 'safiy', 'acquisition', 'h2ops', 'communications', 'nupa']);
  assert.equal(presentationControlFor('Skip to the next section.'), null);
  assert.equal(presentationControlFor('Passez à la section suivante.'), null);
  assert.equal(presentationControlFor('Next step.'), 'next');
});

test('lean tour keeps every section, two deep projects and three brief projects', () => {
  const source = createPortfolioPresentation({ locale: 'en' });
  const lean = leanPortfolioPresentation(source, {
    locale: 'en',
    deepProjectIds: ['acquisition', 'communications'],
    briefProjectIds: ['knowledge', 'h2ops', 'safiy']
  });
  assert.ok(lean.some(({ id }) => id === 'me:intro'));
  assert.ok(lean.some(({ section }) => section === 'journey'));
  assert.ok(lean.some(({ id }) => id === 'selected-work'));
  assert.ok(lean.some(({ id }) => id === 'contact'));
  for (const id of ['acquisition', 'communications']) {
    assert.equal(lean.filter((step) => step.projectId === id && step.deepProject).length, 3);
  }
  for (const id of ['knowledge', 'h2ops', 'safiy']) {
    assert.equal(lean.filter((step) => step.projectId === id && step.briefProject).length, 1);
  }
  assert.ok(lean.length <= 18, `lean tour has ${lean.length} beats`);
  assert.equal(presentationCheckInCount(lean, 'en', 'balanced', 'balanced'), 3);
  const estimate = estimatePresentationDuration(lean, { checkIns: 3 });
  assert.ok(estimate.maxSeconds / 60 <= 8, `estimate ${estimate.maxSeconds / 60} minutes`);
});

test('voice-duration estimates scale with the selected itinerary and handle empty plans', () => {
  const briefSteps = portfolioPresentationForScope(createPortfolioPresentation(), 'highlights');
  const completeSteps = portfolioPresentationForScope(createPortfolioPresentation(), 'all');
  const brief = estimatePresentationDuration(briefSteps, {
    checkIns: presentationCheckInCount(briefSteps, 'en', 'balanced', 'balanced')
  });
  const complete = estimatePresentationDuration(completeSteps, {
    checkIns: presentationCheckInCount(completeSteps, 'en', 'balanced', 'balanced')
  });
  assert.equal(presentationCheckInCount(completeSteps, 'en', 'balanced', 'balanced'), 6,
    'The full tour should estimate exactly the six configured section-boundary check-ins');
  assert.ok(brief.minSeconds > 0);
  assert.ok(brief.minSeconds < brief.maxSeconds);
  assert.ok(complete.minSeconds > brief.minSeconds);
  assert.ok(complete.maxSeconds > brief.maxSeconds);
  assert.deepEqual(estimatePresentationDuration([]), { minSeconds: 0, maxSeconds: 0 });
});
