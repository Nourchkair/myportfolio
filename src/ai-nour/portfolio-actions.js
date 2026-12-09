import { parseRoute, routeForSection } from '../app/routes.js';

const navigation = {
  navigate: (action) => ['navigateTo', [action.section], routeForSection(action.section), `section:${action.section}`],
  showProjectCard: (action) => ['showProjectCard', [action.projectId], '/projects', `project-card:${action.projectId}`],
  openProject: (action) => ['openProject', [action.projectId], `/projects/${action.projectId}`, `project:${action.projectId}`],
  openProjectFlow: ({ projectId, nodeId }) => ['openProjectFlow', [projectId, nodeId],
    routeForSection('flow', { projectId, nodeId }), nodeId ? `flow-node:${projectId}:${nodeId}` : `flow:${projectId}`],
  openJourneyChapter: ({ chapterId }) => ['openJourneyChapter', [chapterId], `/journey/${chapterId}`, `journey-chapter:${chapterId}`],
  openContact: () => ['openContact', [], '/contact', 'section:contact']
};

export function matchesPortfolioView(status, route, action) {
  if (!status || status.route !== route.path) return false;
  const { home, about, project, contact } = status.context || {};
  switch (route.name) {
    case 'home': return home?.deck === 'main' && !about?.open && !project?.open && !contact?.open;
    case 'projects': return home?.deck === 'projects' && !about?.open && !project?.open && !contact?.open &&
      (action.type !== 'showProjectCard' || home.activeCardId === action.projectId);
    case 'me': return about?.open && about.view === 'intro';
    case 'brain': return about?.open && about.view === 'brain';
    case 'journey': return about?.open && about.view === 'professional' && (!route.chapterId || about.chapterId === route.chapterId);
    case 'project': return project?.open && project.id === route.projectId && project.view === 'overview';
    case 'flow': return project?.open && project.id === route.projectId && project.view === 'flow' &&
      (!route.nodeId || project.nodeId === route.nodeId);
    case 'contact': return contact?.open;
    default: return false;
  }
}

export async function executePortfolioAction(api, action, { current, actionId, turnId, deadline = 3000 }) {
  const command = Object.hasOwn(navigation, action.type) ? navigation[action.type](action) : null;
  const [method, args, expectedRoute, target] = command || ['applyPresentationAction', [action], action.navigationRoute || action.route];
  const route = typeof expectedRoute === 'string' && expectedRoute ? parseRoute(expectedRoute) : null;
  const targetId = action.waitForTarget || target;
  const started = performance.now();
  const wait = async (predicate) => {
    while (current() && performance.now() - started < deadline) {
      if (predicate()) return true;
      await new Promise((resolve) => setTimeout(resolve, 24));
    }
    return false;
  };
  const outcome = (status, reason = null, retryable = false) => {
    const actual = api.getStatus?.();
    return {
      actionId, turnId, status, reason, retryable, expectedRoute: expectedRoute || null,
      actualRoute: actual?.route || null, requestedTarget: targetId || null,
      targetVisible: targetId ? api.getPresentationTarget?.(targetId)?.visible === true : null,
      transitioning: actual?.transitioning === true
    };
  };
  const finish = (status, reason, retryable) => current()
    ? outcome(status, reason, retryable) : outcome('cancelled', 'VISITOR_OR_TURN_CHANGED');

  if ((expectedRoute && !route) || (command && !expectedRoute)) return finish('failed', 'INVALID_DESTINATION');
  const ready = () => {
    const status = api.getStatus?.();
    return status?.ready && !status.transitioning;
  };
  if (!(await wait(ready)) || !current()) return finish('failed', 'TRANSITION_TIMEOUT', true);
  const verified = () => ready() && (!route || matchesPortfolioView(api.getStatus(), route, action)) &&
    (!targetId || api.getPresentationTarget?.(targetId)?.visible === true);
  if (command && verified()) return finish('verified');
  try {
    const invoke = async () => {
      let timer;
      try {
        return await Promise.race([
          api[method]?.(...args),
          new Promise((resolve) => {
            timer = setTimeout(() => resolve({ ok: false, error: 'COMMAND_TIMEOUT' }), Math.max(0, deadline - (performance.now() - started)));
          })
        ]);
      } finally {
        clearTimeout(timer);
      }
    };
    let result = await invoke();
    if (result?.error?.code === 'BUSY' && api.getStatus?.()?.transitioning && await wait(ready) && current()) {
      result = await invoke();
    }
    if (!result?.ok) {
      const reason = result?.error?.code || result?.error || 'ACTION_UNAVAILABLE';
      if (reason === 'COMMAND_TIMEOUT' && current()) api.cancelPresentationActions?.();
      return finish('failed', reason, reason === 'BUSY');
    }
    if (await wait(verified)) return finish('verified');
    return finish('failed', 'VIEW_NOT_VERIFIED');
  } catch {
    return finish('failed', 'COMMAND_FAILED');
  }
}
