import assert from 'node:assert/strict';
import test from 'node:test';
import { executePortfolioAction } from '../../src/ai-nour/portfolio-actions.js';
import { createCommandApi } from '../../src/app/commands.js';
import { parseRoute, routeForSection } from '../../src/app/routes.js';
import { PROJECTS } from '../../src/data/projects.js';
import { PROFESSIONAL_CHAPTERS } from '../../src/data/journey.js';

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

test('a correct route and view with a missing rendered target is not reported as success', async () => {
  const state = fixture();
  const api = createCommandApi({
    navigateTo: () => {
      state.route = { path: '/projects' };
      state.home = { deck: 'projects' };
      return true;
    },
    getPresentationTarget: () => ({ visible: false })
  }, { getState: () => state });
  const result = await executePortfolioAction(api, action, context);
  assert.equal(result.status, 'failed');
  assert.equal(result.reason, 'VIEW_NOT_VERIFIED');
  assert.equal(result.targetVisible, false);
});

test('every registered portfolio route, view and semantic target verifies through the shared executor', async () => {
  const actions = [
    ...['home', 'me', 'brain', 'journey', 'projects', 'contact'].map((section) => ({
      type: 'navigate', section, waitForTarget: `section:${section}`
    })),
    ...PROFESSIONAL_CHAPTERS.map(({ id }) => ({
      type: 'openJourneyChapter', chapterId: id, waitForTarget: `journey-chapter:${id}`
    })),
    ...PROJECTS.flatMap((project) => [
      { type: 'showProjectCard', projectId: project.id, waitForTarget: `project-card:${project.id}` },
      { type: 'openProject', projectId: project.id, waitForTarget: `project:${project.id}` },
      { type: 'openProjectFlow', projectId: project.id, waitForTarget: `flow:${project.id}` },
      ...project.flow.nodes.map(({ id }) => ({
        type: 'openProjectFlow', projectId: project.id, nodeId: id,
        waitForTarget: `flow-node:${project.id}:${id}`
      }))
    ]),
    { type: 'openContact', waitForTarget: 'section:contact' }
  ];
  assert.equal(actions.length, 64, 'expected every registered section, Journey, project, flow, and node action');

  const state = {};
  const setRoute = (path, activeCardId = null) => {
    const route = parseRoute(path);
    state.ready = true;
    state.transition = { active: false };
    state.route = { path: route.path };
    state.section = route.section;
    state.home = { deck: route.name === 'projects' ? 'projects' : 'main', activeCardId };
    state.about = {
      open: ['me', 'brain', 'journey'].includes(route.name),
      view: route.name === 'brain' ? 'brain' : route.name === 'journey' ? 'professional' : 'intro',
      chapterId: route.chapterId || null
    };
    state.project = {
      open: ['project', 'flow'].includes(route.name),
      id: route.projectId || null,
      view: route.name === 'flow' ? 'flow' : 'overview',
      nodeId: route.nodeId || null
    };
    state.contact = { open: route.name === 'contact' };
  };

  for (const action of actions) {
    setRoute('/home');
    let expectedTarget = action.waitForTarget;
    const adapter = {
      navigateTo: (section) => { setRoute(routeForSection(section)); return true; },
      showProjectCard: (projectId) => { setRoute('/projects', projectId); return true; },
      openProject: (projectId) => { setRoute(routeForSection('project', { projectId })); return true; },
      openProjectFlow: (projectId, nodeId) => {
        setRoute(routeForSection('flow', { projectId, nodeId })); return true;
      },
      openJourneyChapter: (chapterId) => { setRoute(routeForSection('journey', { chapterId })); return true; },
      openContact: () => { setRoute(routeForSection('contact')); return true; },
      getPresentationTarget: (targetId) => ({ visible: targetId === expectedTarget })
    };
    const api = createCommandApi(adapter, { getState: () => state });
    const result = await executePortfolioAction(api, action, {
      current: () => true, actionId: 'matrix-action', turnId: 'matrix-turn', deadline: 100
    });
    assert.equal(result.status, 'verified', `${action.type} ${action.waitForTarget}`);
  }
  assert.equal(actions.length, new Set(actions.map(({ type, waitForTarget }) => `${type}:${waitForTarget}`)).size);
});
