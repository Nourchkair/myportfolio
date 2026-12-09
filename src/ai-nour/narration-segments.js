export function stepSelection(project, node, stepIndex, totalSteps) {
  return [
    { type: 'presentationStep', projectId: project.id, nodeId: node.id, stepIndex, totalSteps, label: node.title },
    { type: 'expandElement', targetId: `flow-node:${project.id}:${node.id}` }
  ];
}

export function narrationSegment(project, nodeId, phase = '') {
  if (!project) return [];
  if (!nodeId) {
    const targetId = phase === 'contribution' ? `project-contribution:${project.id}`
      : `project-overview:${project.id}:${phase === 'problem' ? 'challenges' : phase === 'value' ? 'value' : 'what'}`;
    return [{ type: 'spotlightElement', targetId, dim: 0.42, focus: true }, { type: 'pointToElement', targetId }];
  }
  const node = project.flow?.nodes?.find(({ id }) => id === nodeId);
  if (!node) return [];
  const targetId = `flow-node:${project.id}:${node.id}`;
  const actions = [{ type: 'spotlightElement', targetId, dim: 0.38, focus: true }, { type: 'pointToElement', targetId }];
  const incoming = project.flow.connections?.filter(({ to }) => to === node.id) || [];
  if (incoming.length === 1) actions.push({ type: 'traceConnection', projectId: project.id, from: incoming[0].from,
    to: node.id, keepSpotlight: true, cursorTargetId: targetId });
  else if (incoming.length > 1) actions.push({ type: 'traceWorkflow', projectId: project.id, mode: 'branch',
    nodeIds: [node.id, ...incoming.map(({ from }) => from)], preserveViewport: true });
  return actions;
}
// A navigation tool prepares the surface first. Its emphasis uses the same
// playback clock as a managed project step and only refers to rendered targets.
export function navigationSegment(actions, targets) {
  const visible = new Set(targets.filter(({ visible }) => visible).map(({ id }) => id));
  for (const action of [...actions].reverse()) {
    const id = action.waitForTarget || ({
      openJourneyChapter: `journey-chapter:${action.chapterId}`,
      openProject: `project:${action.projectId}`,
      openProjectFlow: action.nodeId ? `flow-node:${action.projectId}:${action.nodeId}` : `flow:${action.projectId}`,
      navigate: `section:${action.section}`,
      openContact: 'contact'
    })[action.type];
    if (!visible.has(id)) continue;
    if (action.type === 'openProjectFlow' && !action.nodeId) {
      return [{ type: 'traceWorkflow', projectId: action.projectId, mode: 'all', preserveViewport: true, overview: true }];
    }
    if (action.type === 'openProject') {
      const overview = `project-overview:${action.projectId}:what`;
      return [{ type: 'guideNarration', targetIds: [visible.has(overview) ? overview : id], quotes: [] }];
    }
    return [{ type: 'pointToElement', targetId: id }];
  }
  return [];
}
