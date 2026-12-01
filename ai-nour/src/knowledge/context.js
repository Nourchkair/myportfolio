import { getEntities } from './retrieval.js';

const entities = getEntities();
const projectById = new Map(entities.projects.map((project) => [project.id, project]));
const chapterById = new Map(entities.chapters.map((chapter) => [chapter.id, chapter]));
const sections = new Set(['home', 'me', 'brain', 'journey', 'projects', 'contact', 'reading']);
const TARGET_ACTIONS = new Set(['navigate', 'scroll', 'highlight', 'spotlight', 'hover', 'expand', 'collapse', 'point', 'trace', 'zoom', 'compare']);
const TARGET_ID = /^(?:(?:journey|contact|about)|(?:(?:section|main-card|project-card|project|project-hero|project-overview|project-contribution|project-text|project-tag|flow|flow-node|flow-link|journey-chapter|journey-tab|journey-text|journey-chip|control):[a-zA-Z0-9_:>.-]+))$/;

function text(value, max = 160) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function normalizeTarget(input) {
  if (!input || typeof input !== 'object') return null;
  const id = text(input.id, 140);
  if (!id || !TARGET_ID.test(id)) return null;
  const actions = Array.isArray(input.actions)
    ? [...new Set(input.actions.filter((action) => typeof action === 'string' && TARGET_ACTIONS.has(action)))].slice(0, 10)
    : [];
  const relationships = Array.isArray(input.relationships)
    ? input.relationships.filter((item) => typeof item === 'string').map((item) => text(item, 100)).filter(Boolean).slice(0, 8)
    : [];
  return {
    id,
    kind: text(input.kind, 40),
    label: text(input.label, 100),
    description: text(input.description, 220),
    actions,
    relationships,
    knowledgeRef: text(input.knowledgeRef, 140) || null,
    visible: input.visible === true
  };
}

function normalizeInteraction(input, currentRoute = null) {
  if (!input || typeof input !== 'object') return null;
  const route = (value) => {
    const path = text(value, 120);
    return path.startsWith('/') ? path : null;
  };
  const target = (value) => {
    if (!value || typeof value !== 'object') return null;
    const targetRoute = route(value.route);
    if (targetRoute && currentRoute && targetRoute !== currentRoute) return null;
    return {
      targetId: text(value.targetId, 160) || null,
      label: text(value.label, 140) || null,
      description: text(value.description, 220) || null,
      at: Number(value.at) || null,
      route: targetRoute
    };
  };
  const selection = input.selection && typeof input.selection === 'object' &&
    (!route(input.selection.route) || !currentRoute || route(input.selection.route) === currentRoute)
    ? {
        text: text(input.selection.text, 500) || '',
        targetId: text(input.selection.targetId, 160) || null,
        label: text(input.selection.label, 140) || null,
        at: Number(input.selection.at) || null,
        route: route(input.selection.route)
      }
    : null;
  const scroll = input.scroll && typeof input.scroll === 'object' &&
    (!route(input.scroll.route) || !currentRoute || route(input.scroll.route) === currentRoute)
    ? {
        x: Math.max(0, Number(input.scroll.x) || 0),
        y: Math.max(0, Number(input.scroll.y) || 0),
        percent: Math.min(100, Math.max(0, Number(input.scroll.percent) || 0)),
        horizontalPercent: Math.min(100, Math.max(0, Number(input.scroll.horizontalPercent) || 0)),
        axis: ['vertical', 'horizontal', 'both'].includes(input.scroll.axis) ? input.scroll.axis : null,
        surface: text(input.scroll.surface, 40) || null,
        at: Number(input.scroll.at) || null,
        route: route(input.scroll.route)
      }
    : null;
  const activeScrollContainer = input.activeScrollContainer && typeof input.activeScrollContainer === 'object' &&
    (!route(input.activeScrollContainer.route) || !currentRoute || route(input.activeScrollContainer.route) === currentRoute)
    ? {
        id: text(input.activeScrollContainer.id, 80) || null,
        surface: text(input.activeScrollContainer.surface, 40) || null,
        route: route(input.activeScrollContainer.route),
        at: Number(input.activeScrollContainer.at) || null
      }
    : null;
  const recent = Array.isArray(input.recent)
    ? input.recent.filter((item) =>
        !route(item?.route) || !currentRoute || route(item.route) === currentRoute
      ).slice(0, 8).map((item) => ({
        type: text(item?.type, 40) || '',
        targetId: text(item?.targetId, 160) || null,
        label: text(item?.label, 100) || null,
        description: text(item?.description, 220) || null,
        surface: text(item?.surface, 40) || null,
        axis: ['vertical', 'horizontal', 'both'].includes(item?.axis) ? item.axis : null,
        percent: Math.min(100, Math.max(0, Number(item?.percent) || 0)),
        horizontalPercent: Math.min(100, Math.max(0, Number(item?.horizontalPercent) || 0)),
        at: Number(item?.at) || null,
        route: route(item?.route)
      })).filter((item) => item.type)
    : [];
  const hover = target(input.hover);
  const focus = target(input.focus);
  const click = target(input.click);
  if (!selection?.text && !hover && !focus && !click && !scroll && !activeScrollContainer && !recent.length) return null;
  return {
    selection,
    hover,
    focus,
    click,
    scroll,
    activeScrollContainer,
    recent
  };
}

export function normalizePortfolioContext(input) {
  if (!input || typeof input !== 'object') return null;
  const section = sections.has(input.section) ? input.section : null;
  const project = projectById.get(input.projectId) || null;
  const chapter = chapterById.get(input.chapterId) || null;
  const nodeId = project && typeof input.nodeId === 'string' && project.flowNodes.includes(input.nodeId) ? input.nodeId : null;
  const route = text(input.route, 120);
  const presentationProject = projectById.get(input.presentation?.projectId) || null;
  const presentationNodeId = presentationProject && typeof input.presentation?.nodeId === 'string' && presentationProject.flowNodes.includes(input.presentation.nodeId)
    ? input.presentation.nodeId
    : null;
  if (!section && !project && !chapter) return null;
  const targets = Array.isArray(input.targets)
    ? input.targets.map(normalizeTarget).filter(Boolean).slice(0, 80)
    : [];
  return {
    section,
    route: route.startsWith('/') ? route : null,
    projectId: project?.id || null,
    projectTitle: project?.title || null,
    projectName: project?.project || null,
    projectCategory: project?.category || null,
    projectView: ['overview', 'flow'].includes(input.projectView) ? input.projectView : null,
    chapterId: chapter?.id || null,
    chapterTitle: chapter?.title || null,
    chapterLabel: chapter?.label || null,
    nodeId,
    view: text(input.view, 40) || null,
    navigationSource: input.navigationSource === 'assistant' ? 'assistant' : 'visitor',
    revision: Number(input.revision) || 0,
    targets,
    interaction: normalizeInteraction(input.interaction, route.startsWith('/') ? route : null),
    presentation: input.presentation && typeof input.presentation === 'object'
      ? {
          active: input.presentation.active === true,
          projectId: presentationProject?.id || null,
          nodeId: presentationNodeId,
          paused: input.presentation.paused === true,
          stepIndex: Number(input.presentation.stepIndex) || 0,
          totalSteps: Number(input.presentation.totalSteps) || 0,
          label: text(input.presentation.label, 100) || null
        }
      : null
  };
}

export function contextQuery(context) {
  if (!context) return '';
  return [
    context.projectTitle,
    context.projectName,
    context.projectCategory,
    context.chapterTitle,
    context.chapterLabel,
    context.section,
    context.nodeId,
    context.view
  ].filter(Boolean).join(' ');
}

export function contextInstruction(context) {
  if (!context) return '';
  const parts = [];
  if (context.section) parts.push(`section: ${context.section}`);
  if (context.projectTitle) parts.push(`project: ${context.projectTitle} (${context.projectId})`);
  if (context.projectCategory) parts.push(`project category: ${context.projectCategory}`);
  if (context.projectView) parts.push(`project view: ${context.projectView}`);
  if (context.nodeId) parts.push(`flow node: ${context.nodeId}`);
  if (context.chapterTitle) parts.push(`journey chapter: ${context.chapterTitle} (${context.chapterId})`);
  if (context.route) parts.push(`route: ${context.route}`);
  if (context.revision) parts.push(`context revision: ${context.revision}`);
  if (context.navigationSource) parts.push(`last navigation: ${context.navigationSource}`);
  if (context.presentation?.active) parts.push(`active presentation: ${context.presentation.projectId || 'unknown'}${context.presentation.nodeId ? ` at ${context.presentation.nodeId}` : ''}${context.presentation.paused ? ' (paused)' : ''}${context.presentation.stepIndex ? ` step ${context.presentation.stepIndex}/${context.presentation.totalSteps || '?'}` : ''}`);
  if (context.targets?.length) parts.push(`visible presentation targets: ${context.targets.filter((target) => target.visible).slice(0, 24).map((target) => target.id).join(', ') || 'none'}`);
  if (context.interaction?.selection?.text) parts.push(`latest selection: "${context.interaction.selection.text}"${context.interaction.selection.targetId ? ` (target ${context.interaction.selection.targetId})` : ''}`);
  const recent = context.interaction?.recent || [];
  const latest = recent.find((item) => ['click', 'scroll'].includes(item.type));
  const secondary = latest ? null : recent.find((item) => ['focus', 'hover'].includes(item.type));
  if (latest) parts.push(`latest ${latest.type}: ${latest.targetId || latest.label || 'element'}${latest.surface ? ` (${latest.surface}${latest.axis ? `, ${latest.axis} scroll` : ''})` : ''}`);
  else if (secondary) parts.push(`secondary ${secondary.type}: ${secondary.targetId || secondary.label || 'element'}`);
  return `The visitor is currently viewing the portfolio with ${parts.join('; ')}. Context priority is: explicit visitor instruction, then the latest text selection, then the latest intentional tap/click or settled scroll context, then the current route and visible content; keyboard focus and pointer hover are secondary cues. If the route or selection differs from an earlier presentation, use the latest context and do not continue the previous project. Resolve "this/that" against this view; ask a brief clarifying question if the reference is genuinely ambiguous. Never override manual visitor navigation or assume they want to leave the current view. Use only the listed presentation target IDs for visual actions.`;
}
