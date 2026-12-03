import assert from 'node:assert/strict';
import test from 'node:test';
import { PROJECTS } from '../../src/data/projects.js';
import { narrationSegment, navigationSegment, stepSelection } from '../../src/ai-nour/narration-segments.js';
import { createPortfolioPresentation, portfolioStepPrompt } from '../../src/ai-nour/portfolio-presentation.js';

test('prepared surfaces get one audible-boundary pointer only while rendered', () => {
  for (const section of ['home', 'me', 'brain', 'journey', 'projects', 'contact']) {
    const id = `section:${section}`;
    assert.deepEqual(navigationSegment([{ type: 'navigate', section }], [{ id, visible: true }]), [{ type: 'pointToElement', targetId: id }]);
    assert.deepEqual(navigationSegment([{ type: 'navigate', section }], [{ id, visible: false }]), []);
  }
  assert.deepEqual(navigationSegment([{ type: 'openJourneyChapter', chapterId: 'sales' }], [{ id: 'journey-chapter:sales', visible: true }]),
    [{ type: 'pointToElement', targetId: 'journey-chapter:sales' }]);
});

test('the shared portfolio tour covers About, Brain, all Journey chapters and each of five projects in both locales', () => {
  for (const locale of ['en', 'fr']) {
    const steps = createPortfolioPresentation({ locale });
    assert.equal(steps.length, 31);
    assert.deepEqual(createPortfolioPresentation({ locale, scope: 'me' }).map(({ id }) => id), ['me:intro']);
    assert.deepEqual(createPortfolioPresentation({ locale, scope: 'brain' }).map(({ id }) => id),
      ['brain:thinking', 'brain:work', 'brain:direction']);
    assert.equal(createPortfolioPresentation({ locale, scope: 'journey' }).length, 6);
    assert.equal(createPortfolioPresentation({ locale, scope: 'projects' }).length, 21);
    assert.deepEqual(steps.filter(({ id }) => id.startsWith('journey:')).map(({ id }) => id.split(':')[1]),
      ['entry', 'sales', 'commercial', 'education', 'technology', 'direction']);
    const projects = ['acquisition', 'h2ops', 'communications', 'knowledge', 'safiy'];
    assert.deepEqual([...new Set(steps.filter(({ projectId }) => projectId).map(({ projectId }) => projectId))], projects);
    for (const step of steps) {
      assert.ok(step.facts.length > 0, `${locale} ${step.id} has grounded facts`);
      assert.ok(step.targetId);
      if (step.projectId && step.navigation) assert.equal(step.navigation.route, `/projects/${step.projectId}`);
      const opening = portfolioStepPrompt(step, { locale, progress: 1, total: steps.length, opening: true });
      assert.match(opening, locale === 'fr' ? /French/ : /English/);
      assert.match(opening, /Begin the tour with this segment/);
      assert.doesNotMatch(opening, /Connect this segment naturally to the previous one/);
      assert.match(portfolioStepPrompt(step, { locale, progress: 2, total: steps.length }), /Connect this segment naturally to the previous one/);
    }
  }
});

test('all project segments point to the narrated target and only use existing graph edges', () => {
  assert.equal(PROJECTS.length, 5);
  for (const project of PROJECTS) {
    assert.equal(narrationSegment(project, null, 'problem')[0].targetId, `project-overview:${project.id}:challenges`);
    assert.equal(narrationSegment(project, null, 'contribution')[0].targetId, `project-contribution:${project.id}`);
    for (const [index, node] of project.flow.nodes.entries()) {
      const selected = stepSelection(project, node, index + 1, project.flow.nodes.length);
      const actions = narrationSegment(project, node.id);
      assert.equal(actions[1].targetId, selected[1].targetId);
      for (const action of actions) {
        if (action.type === 'traceConnection') assert.ok(project.flow.connections.some(({ from, to }) => from === action.from && to === action.to));
        if (action.type === 'traceWorkflow') for (const from of action.nodeIds.slice(1)) {
          assert.ok(project.flow.connections.some((edge) => edge.from === from && edge.to === node.id));
        }
      }
    }
  }
});
