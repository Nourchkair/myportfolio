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
