import { PROJECTS, PROJECT_BY_ID } from '../data/projects.js?v=3';
import { PROFESSIONAL_CHAPTERS } from '../data/journey.js?v=3';

const CHAPTER_BY_ID = Object.fromEntries(PROFESSIONAL_CHAPTERS.map((chapter) => [chapter.id, chapter]));
const MAIN_CARDS = ['journey', 'profile', 'projects'];
let app = null;
let dom = null;
let presentation = { active: false, paused: false, projectId: null, nodeId: null, stepIndex: 0, totalSteps: 0, label: '' };
let highlights = new Map();
let textHighlights = [];
let spotlightId = null;
let spotlightElement = null;
let cursorId = null;
let cursorLabel = '';
let cursorPoint = null;
let cursorRange = null;
let cursorSweep = null;
let cursorSweepFrame = 0;
let cursorOrigin = null;
let cursorLocation = null;
let narrationRange = null;
let keyPhraseTimer = 0;
let workflowCueTimers = [];
let hoverId = null;
let compareIds = [];
let zoomState = null;
let effectEpoch = 0;
let sequenceTimer = null;
let sequenceResolve = null;
let pulseFrame = null;
let pulseToken = 0;
let syncFrame = null;
let tooltipId = null;
let captionText = '';
let lastFocus = null;
let observer = null;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const wait = (ms) => new Promise((resolve) => {
  sequenceResolve = resolve;
  sequenceTimer = setTimeout(() => {
    sequenceTimer = null;
    sequenceResolve = null;
    resolve();
  }, ms);
});

function isReducedMotion() {
  return app?.isReducedMotion?.() === true || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function projectOpen(projectId) {
  const overlay = document.getElementById('project');
  return Boolean(overlay?.classList.contains('open') && overlay.dataset.project === projectId);
}

function flowOpen(projectId) {
  const overlay = document.getElementById('project');
  return Boolean(projectOpen(projectId) && overlay.classList.contains('project-flow-mode'));
}

function aboutOpen() {
  return Boolean(document.getElementById('aboutView')?.classList.contains('open'));
}

function journeyChapterOpen(chapterId) {
  const tab = document.querySelector(`[data-pro-chapter="${chapterId}"][aria-selected="true"]`);
  return Boolean(aboutOpen() && tab && document.getElementById('proChapter'));
}

function targetIsVisible(element) {
  if (!element || !element.isConnected) return false;
  if (element.closest('[inert]')) return false;
  if (element instanceof SVGElement && typeof element.getBBox === 'function') {
    const box = element.getBBox();
    return (box.width > 0 || box.height > 0) && getComputedStyle(element).visibility !== 'hidden';
  }
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return rect.width > 1 && rect.height > 1 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0
    && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
}

function inViewport(element) {
  if (!targetIsVisible(element)) return false;
  const rect = element.getBoundingClientRect();
  const step = element.closest('.pw-flow-steps-view');
  if (step) {
    const headerBottom = document.querySelector('#projectFlow .pw-flow-bar')?.getBoundingClientRect().bottom;
    const dockTop = document.getElementById('ainourPill')?.getBoundingClientRect().top;
    const safeTop = Number.isFinite(headerBottom) ? headerBottom + 8 : 0;
    const safeBottom = Number.isFinite(dockTop) && dockTop > 0 ? dockTop - 8 : innerHeight;
    return rect.top >= safeTop && rect.top < safeBottom && rect.bottom > safeTop;
  }
  const map = element.closest('.pw-flow-map-view');
  if (map) {
    const viewport = map.querySelector('.pw-flow-viewport')?.getBoundingClientRect();
    if (viewport) {
      return rect.top >= viewport.top && rect.bottom <= viewport.bottom &&
        rect.left >= viewport.left && rect.right <= viewport.right;
    }
  }
  return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;
}

function projectById(id) {
  return PROJECT_BY_ID[id] || null;
}

function flowNode(projectId, nodeId) {
  return projectById(projectId)?.flow?.nodes?.find((node) => node.id === nodeId) || null;
}

function flowConnections(projectId) {
  return projectById(projectId)?.flow?.connections || [];
}

function activeFlowSurface() {
  return document.querySelector('#projectFlow [data-flow-surface]:not([hidden])');
}

function flowNodeElement(projectId, nodeId) {
  if (!flowOpen(projectId)) return null;
  return activeFlowSurface()?.querySelector(`[data-flow-node="${nodeId}"]`) || null;
}

function flowLinkElement(projectId, connection) {
  if (!flowOpen(projectId)) return null;
  const surface = activeFlowSurface();
  if (surface?.dataset.flowSurface === 'map') {
    return surface.querySelector(`.pw-flow-link[data-from="${connection.from}"][data-to="${connection.to}"]`) || null;
  }
  return surface?.querySelector(`[data-flow-link-from="${connection.from}"][data-flow-link-to="${connection.to}"]`) || null;
}

function flowDetailElement(projectId, nodeId) {
  if (!flowOpen(projectId)) return null;
  const surface = activeFlowSurface();
  if (surface?.dataset.flowSurface === 'steps') {
    const trigger = surface.querySelector(`.pw-flow-step-toggle.is-active[aria-expanded="true"][data-flow-node="${nodeId}"]`);
    return trigger ? document.getElementById(trigger.getAttribute('aria-controls')) : null;
  }
  const active = surface?.querySelector(`.pw-flow-node.is-active[data-flow-node="${nodeId}"]`);
  const tip = document.getElementById('projectFlowTip');
  return surface?.dataset.flowSurface === 'map' && active && tip && !tip.hidden ? tip : null;
}

function cardElement(deck, index) {
  return document.querySelector(`#cardStage .os-card[data-deck="${deck}"][data-deck-index="${index}"]`);
}

function projectCardIndex(projectId) {
  return PROJECTS.findIndex((project) => project.id === projectId);
}

function projectTargetElement(projectId, selector) {
  if (!projectOpen(projectId)) return null;
  return document.querySelector(selector);
}

function stableSlug(value, max = 44) {
  const normalized = String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
  return normalized || 'item';
}

function stableKey(value, { hash = false, max = 40 } = {}) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  const slug = stableSlug(text, max);
  if (!hash) return slug;
  let valueHash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    valueHash ^= text.charCodeAt(index);
    valueHash = Math.imul(valueHash, 16777619);
  }
  return `${slug}-${(valueHash >>> 0).toString(36).slice(0, 6)}`;
}

function textNode(selector, value, root = document) {
  if (!root) return null;
  const wanted = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!wanted) return null;
  const nodes = [...root.querySelectorAll(selector)];
  return nodes.find((node) => String(node.textContent || '').replace(/\s+/g, ' ').trim() === wanted)
    || nodes.find((node) => String(node.textContent || '').replace(/\s+/g, ' ').trim().includes(wanted.slice(0, 40)))
    || null;
}

function buildTargets() {
  const targets = [];
  const add = (target) => { if (target) targets.push(target); };
  const sectionTarget = (section, label, description, element) => add({
    id: `section:${section}`,
    kind: 'section',
    label,
    description,
    actions: ['navigate', 'highlight', 'spotlight', 'point', 'scroll'],
    relationships: [],
    knowledgeRef: `section:${section}`,
    element
  });
  sectionTarget('home', 'Portfolio home', 'The main portfolio carousel.', () =>
    app?.getState()?.route.path === '/home' ? document.getElementById('carouselPanel') : null);
  sectionTarget('me', 'About Nour', 'Nour’s profile and background.', () =>
    app?.getState()?.route.path === '/me' ? document.getElementById('aboutView') : null);
  sectionTarget('brain', 'My Brain', 'Nour’s approach to thinking and working.', () => document.querySelector('.me-view--brain'));
  [
    ['think', 'How Nour thinks', 'Nour’s approach to incentives, evidence and second-order effects.', '#meThinkTitle'],
    ['work', 'How Nour works', 'Nour’s practical approach to outcomes, constraints and iteration.', '#meWorkTitle'],
    ['direction', 'Nour’s direction', 'Nour’s professional interests and direction.', '#meDirectionTitle']
  ].forEach(([panel, label, description, selector]) => add({
    id: `brain-panel:${panel}`, kind: 'brain-panel', label, description,
    actions: ['navigate', 'highlight', 'spotlight', 'point', 'scroll'],
    relationships: ['section:brain'], knowledgeRef: 'about:brain',
    element: () => aboutOpen() ? document.querySelector(`.me-view--brain ${selector}`)?.closest('.me-panel') : null
  }));
  sectionTarget('journey', 'My Journey', 'Nour’s professional journey.', () =>
    app?.getState()?.about.view === 'professional' ? document.getElementById('aboutView') : null);
  sectionTarget('projects', 'Projects', 'The selected project collection.', () =>
    app?.getState()?.route.path === '/projects' ? document.getElementById('carouselPanel') : null);
  sectionTarget('contact', 'Contact', 'Contact and career/consulting options.', () => document.getElementById('contactPanel'));
  add({ id: 'about', kind: 'about', label: 'About Nour', description: 'Nour’s profile and professional story.', actions: ['navigate', 'highlight', 'spotlight', 'point'], relationships: [], knowledgeRef: 'about', element: () => document.getElementById('aboutView') });
  add({ id: 'journey', kind: 'journey', label: 'My Journey', description: 'The professional journey timeline.', actions: ['navigate', 'highlight', 'spotlight', 'point'], relationships: PROFESSIONAL_CHAPTERS.map((chapter) => `journey-chapter:${chapter.id}`), knowledgeRef: 'journey', element: () => document.getElementById('aboutView') });
  add({ id: 'contact', kind: 'contact', label: 'Contact', description: 'Contact and career/consulting options.', actions: ['navigate', 'highlight', 'spotlight', 'point'], relationships: [], knowledgeRef: 'contact', element: () => document.getElementById('contactPanel') });

  MAIN_CARDS.forEach((card, index) => add({
    id: `main-card:${card}`,
    kind: 'main-card',
    label: card === 'journey' ? 'My Journey card' : card === 'profile' ? 'Nour Chkair card' : 'Projects card',
    description: card === 'journey' ? 'The journey card.' : card === 'profile' ? 'The profile card.' : 'The projects collection card.',
    actions: ['navigate', 'highlight', 'spotlight', 'hover', 'expand', 'point', 'scroll'],
    relationships: card === 'projects' ? PROJECTS.map((project) => `project-card:${project.id}`) : [],
    knowledgeRef: card === 'profile' ? 'about' : card === 'journey' ? 'journey' : 'projects',
    element: () => cardElement('main', index)
  }));

  PROJECTS.forEach((project, index) => {
    add({
      id: `project-card:${project.id}`,
      kind: 'project-card',
      project,
      label: project.title,
      description: project.description,
      actions: ['navigate', 'highlight', 'spotlight', 'hover', 'expand', 'point', 'scroll'],
      relationships: [`project:${project.id}`, ...(project.capabilities || []).map((capability) => `project-card:${project.id}:tag:${stableSlug(capability)}`)],
      knowledgeRef: `project:${project.id}`,
      element: () => cardElement('projects', index)
    });
    (project.capabilities || []).slice(0, 8).forEach((capability) => {
      const key = stableSlug(capability);
      add({
        id: `project-card:${project.id}:tag:${key}`,
        kind: 'project-card',
        project,
        tagKey: key,
        label: capability,
        description: `Project capability: ${capability}`,
        actions: ['highlight', 'spotlight', 'point', 'scroll'],
        relationships: [`project-card:${project.id}`],
        knowledgeRef: `project:${project.id}`,
        element: () => textNode('.card-tags span', capability, cardElement('projects', index))
      });
    });
    add({
      id: `project:${project.id}`,
      kind: 'project',
      project,
      label: project.title,
      description: project.description,
      actions: ['navigate', 'highlight', 'spotlight', 'point', 'scroll'],
      relationships: [`project-hero:${project.id}`, `project-overview:${project.id}:what`, `flow:${project.id}`],
      knowledgeRef: `project:${project.id}`,
      element: () => projectOpen(project.id) ? document.getElementById('project') : null
    });
    add({
      id: `project-hero:${project.id}`,
      kind: 'project-hero',
      project,
      label: `${project.title} hero`,
      description: `${project.title}, ${project.category}.`,
      actions: ['highlight', 'spotlight', 'point', 'scroll'],
      relationships: [`project:${project.id}`],
      knowledgeRef: `project:${project.id}`,
      element: () => projectTargetElement(project.id, '#projectHero')
    });
    ['what', 'challenges', 'value'].forEach((view) => add({
      id: `project-overview:${project.id}:${view}`,
      kind: 'project-overview',
      project,
      view,
      label: view === 'what' ? 'What it is' : view === 'challenges' ? 'Business challenges' : 'Business value',
      description: String(view === 'what' ? project.overview?.whatItIs : view === 'challenges' ? project.overview?.challenges?.join(' ') : project.overview?.value?.join(' ') || '').slice(0, 220),
      actions: ['highlight', 'spotlight', 'point', 'scroll'],
      relationships: [`project:${project.id}`],
      knowledgeRef: `project:${project.id}`,
      element: () => projectTargetElement(project.id, view === 'what' ? '#projectBrief .pw-overview-what' : view === 'challenges' ? '#projectBrief .pw-overview-challenges' : '#projectGallery .pw-overview-value')
    }));
    add({
      id: `project-contribution:${project.id}`,
      kind: 'project-contribution',
      project,
      index: null,
      label: 'My contribution',
      description: String(project.overview?.contribution?.lead || '').slice(0, 220),
      actions: ['highlight', 'spotlight', 'point', 'scroll'],
      relationships: [`project:${project.id}`],
      knowledgeRef: `project:${project.id}`,
      element: () => projectTargetElement(project.id, '#projectGallery .pw-overview-contribution')
    });
    (project.capabilities || []).slice(0, 8).forEach((capability) => {
      const key = stableSlug(capability);
      add({
        id: `project-tag:${project.id}:${key}`,
        kind: 'project-tag',
        project,
        key,
        label: capability,
        description: `Project capability: ${capability}`,
        actions: ['highlight', 'spotlight', 'point', 'scroll'],
        relationships: [`project:${project.id}`],
        knowledgeRef: `project:${project.id}`,
        element: () => textNode('.card-tags span', capability, projectTargetElement(project.id, '#projectHero'))
      });
    });
    (project.overview?.contribution?.blocks || []).slice(0, 8).forEach((block) => {
      const key = stableSlug(block.label || block.text);
      add({
        id: `project-contribution:${project.id}:block:${key}`,
        kind: 'project-contribution',
        project,
        key,
        label: block.label || 'My contribution',
        description: String(block.text || '').slice(0, 220),
        actions: ['highlight', 'spotlight', 'point', 'scroll'],
        relationships: [`project-contribution:${project.id}`],
        knowledgeRef: `project:${project.id}`,
        element: () => {
          const root = projectTargetElement(project.id, '#projectGallery .pw-contribution-blocks');
          if (!root) return null;
          return [...root.querySelectorAll('.pw-contribution-block')].find((element) => textNode('span', block.label || 'My contribution', element)) || null;
        }
      });
    });
    ['what', 'challenges', 'value'].forEach((view) => {
      const content = view === 'what'
        ? (Array.isArray(project.overview?.whatItIs) ? project.overview.whatItIs : [project.overview?.whatItIs])
        : view === 'challenges' ? (project.overview?.challenges || []) : (project.overview?.value || []);
      content.slice(0, 12).forEach((paragraph) => {
        const key = stableKey(paragraph, { hash: true });
        add({
          id: `project-text:${project.id}:${view}:${key}`,
          kind: 'project-text',
          project,
          view,
          key,
          label: `${view} · ${String(paragraph || '').slice(0, 60)}`,
          description: String(paragraph || '').slice(0, 220),
          actions: ['highlight', 'spotlight', 'point', 'scroll'],
          relationships: [`project-overview:${project.id}:${view}`],
          knowledgeRef: `project:${project.id}`,
          element: () => {
            if (!projectOpen(project.id)) return null;
            const selector = view === 'what' ? '#projectBrief .pw-overview-what .pw-overview-lead' : view === 'challenges' ? '#projectBrief .pw-overview-challenges li' : '#projectGallery .pw-overview-value li';
            return textNode(selector, paragraph);
          }
        });
      });
    });
    (project.flow?.nodes || []).forEach((node) => add({
      id: `flow-node:${project.id}:${node.id}`,
      kind: 'flow-node',
      project,
      nodeId: node.id,
      label: node.title,
      description: node.explanation,
      actions: ['navigate', 'highlight', 'spotlight', 'hover', 'expand', 'collapse', 'point', 'trace', 'zoom', 'scroll'],
      relationships: flowConnections(project.id).filter((connection) => connection.from === node.id || connection.to === node.id).map((connection) => `flow-link:${project.id}:${connection.from}->${connection.to}`),
      knowledgeRef: `project:${project.id}:flow:${node.id}`,
      element: () => flowNodeElement(project.id, node.id)
    }));
    (project.flow?.nodes || []).forEach((node) => add({
      id: `flow-detail:${project.id}:${node.id}`,
      kind: 'flow-detail',
      project,
      nodeId: node.id,
      label: `${node.title} detail`,
      description: node.explanation,
      actions: ['highlight', 'spotlight', 'point'],
      relationships: [`flow-node:${project.id}:${node.id}`],
      knowledgeRef: `project:${project.id}:flow:${node.id}`,
      element: () => {
        if (!flowOpen(project.id)) return null;
        return flowDetailElement(project.id, node.id);
      }
    }));
    flowConnections(project.id).forEach((connection) => add({
      id: `flow-link:${project.id}:${connection.from}->${connection.to}`,
      kind: 'flow-link',
      project,
      from: connection.from,
      to: connection.to,
      label: `${flowNode(project.id, connection.from)?.title || connection.from} → ${flowNode(project.id, connection.to)?.title || connection.to}`,
      description: connection.label || `${connection.kind || 'verified'} connection`,
      actions: ['highlight', 'spotlight', 'point', 'trace', 'zoom', 'scroll'],
      relationships: [`flow-node:${project.id}:${connection.from}`, `flow-node:${project.id}:${connection.to}`],
      knowledgeRef: `project:${project.id}:flow:${connection.from}`,
      element: () => flowLinkElement(project.id, connection)
    }));
    if (project.flow) add({
      id: `flow:${project.id}`,
      kind: 'flow',
      project,
      label: project.flow.title,
      description: project.flow.intro,
      actions: ['navigate', 'highlight', 'spotlight', 'point', 'trace', 'zoom', 'scroll'],
      relationships: project.flow.nodes.map((node) => `flow-node:${project.id}:${node.id}`),
      knowledgeRef: `project:${project.id}:flow:intro`,
      element: () => flowOpen(project.id) ? document.getElementById('projectFlow') : null
    });
  });

  PROFESSIONAL_CHAPTERS.forEach((chapter) => {
    add({
      id: `journey-tab:${chapter.id}`,
      kind: 'journey-tab',
      chapter,
      label: chapter.title,
      description: `${chapter.label} · ${chapter.period}`,
      actions: ['navigate', 'highlight', 'spotlight', 'hover', 'expand', 'point', 'scroll'],
      relationships: [`journey`],
      knowledgeRef: `journey:${chapter.id}`,
      element: () => document.querySelector(`[data-pro-chapter="${chapter.id}"]`)
    });
    add({
      id: `journey-chapter:${chapter.id}`,
      kind: 'journey-chapter',
      chapter,
      label: chapter.title,
      description: String(chapter.paragraphs?.[0] || chapter.label || '').slice(0, 220),
      actions: ['navigate', 'highlight', 'spotlight', 'point', 'scroll'],
      relationships: [`journey`],
      knowledgeRef: `journey:${chapter.id}`,
      element: () => journeyChapterOpen(chapter.id) ? document.getElementById('proChapter') : null
    });
    (chapter.paragraphs || []).slice(0, 12).forEach((paragraph) => {
      const key = stableKey(paragraph, { hash: true });
      add({
        id: `journey-text:${chapter.id}:${key}`,
        kind: 'journey-text',
        chapter,
        key,
        label: `${chapter.title} · ${String(paragraph).slice(0, 60)}`,
        description: String(paragraph).slice(0, 220),
        actions: ['highlight', 'spotlight', 'point', 'scroll'],
        relationships: [`journey-chapter:${chapter.id}`],
        knowledgeRef: `journey:${chapter.id}`,
        element: () => journeyChapterOpen(chapter.id) ? textNode('#proChapter .pro-narrative p', paragraph) : null
      });
    });
    (chapter.capabilities || []).slice(0, 12).forEach((capability) => {
      const key = stableSlug(capability);
      add({
        id: `journey-chip:${chapter.id}:${key}`,
        kind: 'journey-chip',
        chapter,
        key,
        label: capability,
        description: `Journey capability: ${capability}`,
        actions: ['highlight', 'spotlight', 'point', 'scroll'],
        relationships: [`journey-chapter:${chapter.id}`],
        knowledgeRef: `journey:${chapter.id}`,
        element: () => journeyChapterOpen(chapter.id) ? textNode('#proChapter .pro-chips span', capability) : null
      });
    });
  });

  return targets;
}

function targetIndex(limit = 240) {
  const targets = buildTargets();
  return targets.map((target) => ({
    id: target.id,
    kind: target.kind,
    label: target.label,
    description: target.description,
    actions: target.actions,
    relationships: target.relationships,
    knowledgeRef: target.knowledgeRef,
    visible: targetIsVisible(target.element?.())
  })).slice(0, limit);
}

function getTargets({ visibleOnly = false, limit = 120 } = {}) {
  const targets = targetIndex(limit + 40);
  const selected = visibleOnly ? targets.filter((target) => target.visible) : targets;
  return { targets: selected.slice(0, limit) };
}

function getTarget(id) {
  return buildTargets().find((target) => target.id === id) || null;
}

function getTargetForElement(element) {
  if (!(element instanceof Element)) return null;
  const candidate = element.closest('[data-flow-node], .os-card, .project-card, .pro-narrative p, .pw-contribution-block, .card-tags span, .pro-chips span, [data-pro-chapter], button, a') || element;
  const depth = (node) => {
    let value = 0;
    let current = node;
    while (current) { value += 1; current = current.parentElement; }
    return value;
  };
  const matches = buildTargets().map((item) => ({ item, resolved: item.element?.() })).filter(({ resolved }) => {
    return resolved && (resolved === candidate || resolved.contains(candidate) || candidate.contains(resolved));
  });
  if (!matches.length) return null;
  matches.sort((a, b) => {
    const aExact = a.resolved === candidate ? 1 : 0;
    const bExact = b.resolved === candidate ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return depth(b.resolved) - depth(a.resolved);
  });
  const target = matches[0].item;
  return { id: target.id, kind: target.kind, label: target.label, description: target.description, knowledgeRef: target.knowledgeRef };
}

function resolveElement(id) {
  const target = buildTargets().find((item) => item.id === id);
  return target?.element?.() || null;
}

function effectiveId(id) {
  if (id.startsWith('project-card:')) {
    const parts = id.split(':');
    const projectId = parts[1];
    if (projectOpen(projectId)) return parts.length === 4 && parts[2] === 'tag' ? `project-tag:${projectId}:${parts[3]}` : `project-hero:${projectId}`;
  }
  return id;
}

function navigationFor(id) {
  if (id.startsWith('brain-panel:')) return { method: 'navigateTo', args: ['brain'] };
  if (id.startsWith('section:')) {
    const section = id.split(':')[1];
    return { method: 'navigateTo', args: [section] };
  }
  if (id.startsWith('main-card:')) {
    const card = id.split(':')[1];
    return { method: 'navigateTo', args: [card === 'profile' ? 'me' : card] };
  }
  if (id === 'contact') return { method: 'openContact', args: [] };
  if (id === 'about' || id === 'journey' || id.startsWith('journey-')) {
    const chapterId = id.split(':')[1];
    return { method: 'openJourneyChapter', args: chapterId && CHAPTER_BY_ID[chapterId] ? [chapterId] : [] };
  }
  if (id.startsWith('project') && !id.startsWith('project-card:')) {
    const projectId = id.split(':')[1];
    return projectById(projectId) ? { method: 'openProject', args: [projectId] } : null;
  }
  if (id.startsWith('project-card:')) {
    const projectId = id.split(':')[1];
    return projectById(projectId) ? { method: 'showProjectCard', args: [projectId] } : null;
  }
  if (id.startsWith('flow')) {
    const [, projectId, rest] = id.split(':');
    const nodeId = rest && rest.includes('->') ? rest.split('->')[0] : rest || null;
    return projectById(projectId) ? { method: 'openProjectFlow', args: [projectId, nodeId] } : null;
  }
  return null;
}

async function ensureVisible(id) {
  const epoch = effectEpoch;
  const effective = effectiveId(id);
  const existing = resolveElement(effective);
  const activeSurface = activeFlowSurface();
  if (existing && existing.closest('[data-flow-surface]') === activeSurface && activeSurface) {
    if (!inViewport(existing)) {
      await scrollElement(existing);
      const started = performance.now();
      while (!inViewport(existing) && performance.now() - started < 900) await nextFrame();
    }
    return epoch === effectEpoch && targetIsVisible(existing) && inViewport(existing);
  }
  if (existing && targetIsVisible(existing)) {
    if (!inViewport(existing)) await scrollElement(existing);
    return epoch === effectEpoch && targetIsVisible(existing);
  }
  const navigation = navigationFor(id) || navigationFor(effective);
  if (navigation) {
    const method = app?.[navigation.method];
    if (typeof method === 'function') await method(...navigation.args);
  }
  await nextFrame();
  if (epoch !== effectEpoch) return false;
  const candidate = resolveElement(effective);
  if (candidate) await scrollElement(candidate);
  const ok = await waitForTarget(effective, 2200);
  return epoch === effectEpoch && ok;
}

async function scrollElement(element) {
  const stepCard = element.closest('.pw-flow-step-card');
  if (stepCard && app?.scrollFlowStep) {
    app.scrollFlowStep(stepCard.dataset.stepCard);
    await nextFrame();
    return;
  }
  const mapTarget = element.closest('.pw-flow-map-view');
  const behavior = isReducedMotion() || (mapTarget && matchMedia('(pointer: coarse)').matches) ? 'auto' : 'smooth';
  element.scrollIntoView({ behavior, block: 'nearest', inline: 'nearest' });
  await nextFrame();
}

function waitForTarget(id, timeout = 2200) {
  const started = performance.now();
  return new Promise((resolve) => {
    const tick = () => {
      const element = resolveElement(effectiveId(id));
      if (element && targetIsVisible(element)) return resolve(true);
      if (performance.now() - started >= timeout) return resolve(false);
      requestAnimationFrame(tick);
    };
    tick();
  });
}

function setCursor(id, label = '', point = null, range = null) {
  stopCursorSweep();
  cursorId = id ? effectiveId(id) : null;
  cursorLabel = label || '';
  cursorPoint = point;
  cursorRange = range;
  if (cursorId && !point && !isReducedMotion()) {
    const start = performance.now();
    cursorSweep = 0;
    cursorOrigin = dom?.cursor.hidden ? null : cursorLocation;
    const target = range ? null : resolveElement(cursorId);
    // Resolve a panel once per movement, rather than rebuilding the target
    // index on every animation frame.
    const tick = (now) => {
      cursorSweep = Math.min(1, (now - start) / 950);
      setCursorPosition(target);
      if (cursorSweep < 1) cursorSweepFrame = requestAnimationFrame(tick);
    };
    cursorSweepFrame = requestAnimationFrame(tick);
  }
  sync();
}

const PANEL_SURFACE_SELECTOR = '.pw-window, .pw-project-card, .pw-project-frame, #projectHero, .contact-panel, .panel, .os-card, .project-card, #carouselPanel, #aboutView, .pro-narrative';

function emphasisElement(id, element) {
  if (!element) return null;
  const target = buildTargets().find((item) => item.id === id);
  if (!target || String(target.kind || '').startsWith('flow')) return element;
  return element.closest(PANEL_SURFACE_SELECTOR) || element;
}

function clearFlowTraceClasses() {
  document.querySelectorAll('#projectFlow .ai-flow-trace').forEach((element) => element.classList.remove('ai-flow-trace'));
}

function clearTextHighlights() {
  for (const entry of textHighlights) {
    for (const element of entry.elements) element.remove();
  }
  textHighlights = [];
  cursorRange = null;
  narrationRange = null;
  hideKeyPhrase();
  stopCursorSweep();
}

function clearHighlights() {
  clearFlowTraceClasses();
  clearTextHighlights();
  for (const element of highlights.values()) {
    element.classList.remove('ai-highlight', 'ai-highlight--outline', 'ai-highlight--glow', 'ai-highlight--emphasis');
  }
  highlights.clear();
}

function clearSpotlight() {
  if (spotlightElement) spotlightElement.classList.remove('ai-spotlight-target');
  spotlightElement = null;
  spotlightId = null;
}

function clearHover() {
  if (hoverId) resolveElement(hoverId)?.classList.remove('ai-hover');
  hoverId = null;
  hideTooltip();
}

function clearConnectors() {
  if (!dom?.connectors) return;
  while (dom.connectors.firstChild) dom.connectors.removeChild(dom.connectors.firstChild);
  compareIds = [];
}

function removePulse() {
  pulseToken += 1;
  if (pulseFrame) cancelAnimationFrame(pulseFrame);
  pulseFrame = null;
  document.querySelectorAll('.ai-flow-pulse').forEach((node) => node.remove());
}

function clearZoom() {
  const canvas = document.querySelector('#projectFlow .pw-flow-canvas');
  if (app?.resetFlowZoom) {
    app.resetFlowZoom();
  } else if (canvas) {
    canvas.style.transform = '';
    canvas.style.transformOrigin = '';
    canvas.classList.remove('ai-zoomed');
  }
  zoomState = null;
}

function cancelPending() {
  effectEpoch += 1;
  workflowCueTimers.forEach(clearTimeout);
  workflowCueTimers = [];
  if (sequenceTimer) {
    clearTimeout(sequenceTimer);
    sequenceTimer = null;
  }
  if (sequenceResolve) {
    const resolve = sequenceResolve;
    sequenceResolve = null;
    resolve({ ok: false, cancelled: true });
  }
  removePulse();
  hideTooltip();
}

function clearEffects() {
  effectEpoch += 1;
  workflowCueTimers.forEach(clearTimeout);
  workflowCueTimers = [];
  clearHighlights();
  clearSpotlight();
  clearHover();
  clearConnectors();
  clearZoom();
  clearFlowTraceClasses();
  cursorId = null;
  cursorLabel = '';
  cursorPoint = null;
  cursorRange = null;
  cursorLocation = null;
  captionText = '';
  if (dom?.caption) dom.caption.hidden = true;
  if (dom?.dim) dom.dim.hidden = true;
  removePulse();
  if (dom?.cursor) dom.cursor.hidden = true;
  if (dom?.connectors) dom.connectors.replaceChildren();
  sync();
}

function highlightTargets(ids, style = 'glow', options = {}) {
  const valid = [];
  for (const id of ids) {
    const targetElement = resolveElement(effectiveId(id));
    if (!targetElement) continue;
    if (!options.force && !targetIsVisible(targetElement)) continue;
    const element = emphasisElement(id, targetElement) || targetElement;
    element.classList.add('ai-highlight', `ai-highlight--${style}`);
    highlights.set(id, element);
    valid.push(id);
  }
  if (valid.length) setCursor(valid[0]);
  scheduleSync();
  return valid;
}

function findTextRange(element, quote) {
  const wanted = String(quote || '').replace(/\s+/g, ' ').trim();
  if (!wanted) return null;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const text = String(node.nodeValue || '');
    const index = text.toLowerCase().replace(/[’']/g, '’').indexOf(wanted.toLowerCase().replace(/[’']/g, '’'));
    if (index >= 0) {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + wanted.length);
      return range;
    }
    node = walker.nextNode();
  }
  return null;
}

function visibleTextRects(range) {
  const textElement = range.startContainer.parentElement;
  if (!targetIsVisible(textElement)) return [];
  const bounds = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  for (let parent = textElement; parent && parent !== document.body; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const rect = parent.getBoundingClientRect();
    if (style.overflowX !== 'visible') {
      bounds.left = Math.max(bounds.left, rect.left);
      bounds.right = Math.min(bounds.right, rect.right);
    }
    if (style.overflowY !== 'visible') {
      bounds.top = Math.max(bounds.top, rect.top);
      bounds.bottom = Math.min(bounds.bottom, rect.bottom);
    }
  }
  return [...range.getClientRects()].map((rect) => {
    const left = Math.max(rect.left, bounds.left);
    const top = Math.max(rect.top, bounds.top);
    return { left, top, width: Math.min(rect.right, bounds.right) - left,
      height: Math.min(rect.bottom, bounds.bottom) - top };
  }).filter(({ width, height }) => width > 2 && height > 2);
}

function renderTextHighlight(range, previous = []) {
  if (!dom?.layer || !range) return [];
  const elements = [];
  for (const [index, rect] of visibleTextRects(range).entries()) {
    const mark = previous[index] || document.createElement('div');
    if (!previous[index]) {
      mark.className = 'ai-text-highlight';
      dom.layer.appendChild(mark);
    }
    mark.style.left = `${rect.left - 3}px`;
    mark.style.top = `${rect.top - 2}px`;
    mark.style.width = `${rect.width + 6}px`;
    mark.style.height = `${rect.height + 4}px`;
    elements.push(mark);
  }
  previous.slice(elements.length).forEach((mark) => mark.remove());
  return elements;
}

function stopCursorSweep() {
  cancelAnimationFrame(cursorSweepFrame);
  cursorSweepFrame = 0;
  cursorSweep = null;
  cursorOrigin = null;
}

function followTextRange(id, range, label = '') {
  setCursor(id, label, null, range);
}

function clearNarrationRange({ keepPointer = false } = {}) {
  if (!narrationRange) return;
  textHighlights = textHighlights.filter((entry) => {
    if (entry.range !== narrationRange) return true;
    entry.elements.forEach((mark) => mark.remove());
    return false;
  });
  if (!keepPointer && cursorRange === narrationRange) setCursor(null);
  narrationRange = null;
  hideKeyPhrase();
}

function hideKeyPhrase() {
  clearTimeout(keyPhraseTimer);
  if (dom?.keyPhrase) dom.keyPhrase.hidden = true;
}

function positionKeyPhrase() {
  if (!dom?.keyPhrase || dom.keyPhrase.hidden || !narrationRange) return;
  const rect = visibleTextRects(narrationRange)[0];
  if (!rect) { hideKeyPhrase(); return; }
  const phrase = dom.keyPhrase;
  phrase.style.left = `${clamp(rect.left, 12, innerWidth - phrase.offsetWidth - 12)}px`;
  phrase.style.top = `${Math.max(8, rect.top - phrase.offsetHeight - 9)}px`;
}

function emphasizeNarration(id, range) {
  if (narrationRange?.startContainer === range.startContainer && narrationRange.startOffset === range.startOffset &&
      narrationRange.endContainer === range.endContainer && narrationRange.endOffset === range.endOffset) return;
  clearNarrationRange({ keepPointer: true });
  narrationRange = range;
  textHighlights.push({ range, elements: [] });
  followTextRange(id, range);
  const text = range.toString().trim();
  if (text.length >= 8 && text.length <= 85) {
    dom.keyPhrase.textContent = text;
    dom.keyPhrase.hidden = false;
    positionKeyPhrase();
    keyPhraseTimer = setTimeout(hideKeyPhrase, 2100);
  }
}

function firstReadableRange(element) {
  const blocks = [...element.querySelectorAll('p, li, h1, h2, h3, h4')];
  for (const block of [...blocks, element]) {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.nodeValue.trim();
      const phrase = text.split(/[.!?;:](?:\s|$)/)[0].split(/\s+/).slice(0, 9).join(' ');
      if (phrase.length < 8 || phrase.length > 85) continue;
      const range = document.createRange();
      const index = node.nodeValue.indexOf(phrase);
      if (index < 0) continue;
      range.setStart(node, index);
      range.setEnd(node, index + phrase.length);
      if (visibleTextRects(range).length) return range;
    }
  }
  return null;
}

async function followNarration(action) {
  const epoch = effectEpoch;
  showCaption(action.caption || '');
  const targets = buildTargets();
  const elements = action.targetIds.map((id) => {
    const element = targets.find((target) => target.id === effectiveId(id))?.element?.();
    return { id, element };
  }).filter(({ element }) => targetIsVisible(element));
  for (const quote of action.quotes) {
    for (const { id, element } of elements) {
      const range = findTextRange(element, quote);
      if (!range) continue;
      if (action.reveal && !visibleTextRects(range).length) {
        range.startContainer.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        await nextFrame();
        if (epoch !== effectEpoch) return { ok: false, cancelled: true };
      }
      if (!visibleTextRects(range).length) continue;
      emphasizeNarration(id, range);
      return { ok: true, quote, targetId: id };
    }
  }
  if (action.type === 'guideNarration' && elements.length) {
    const { id, element } = elements[0];
    const range = firstReadableRange(element);
    if (range) emphasizeNarration(id, range);
    else setCursor(id);
    return { ok: true, targetId: id };
  }
  return { ok: false, error: 'QUOTE_NOT_VISIBLE' };
}

function syncTextHighlights() {
  for (const entry of textHighlights) {
    entry.elements = renderTextHighlight(entry.range, entry.elements);
  }
}

function applyTextHighlight(element, quote) {
  const range = findTextRange(element, quote);
  if (!range) return null;
  const elements = renderTextHighlight(range);
  if (!elements.length) return null;
  textHighlights.push({ range, elements });
  return { range, elements };
}

async function applyHighlight(action) {
  const ids = action.targetIds || [action.targetId];
  if (!action.additive) clearHighlights();
  if (!action.keepSpotlight) clearSpotlight();
  if (!action.sequence) {
    if (action.visibleOnly ? !targetIsVisible(resolveElement(effectiveId(ids[0]))) : !(await ensureVisible(ids[0]))) {
      return { ok: false, error: 'TARGET_NOT_RENDERED' };
    }
    const targetElement = action.quote ? resolveElement(effectiveId(ids[0])) : null;
    const textApplied = targetElement ? applyTextHighlight(targetElement, action.quote) : null;
    if (textApplied) {
      followTextRange(ids[0], textApplied.range, action.label || '');
    }
    const applied = textApplied ? [ids[0]] : highlightTargets(ids, action.style);
    await nextFrame();
    sync();
    return applied.length ? { ok: true, targetIds: applied, ...(textApplied ? { quote: action.quote } : {}) } : { ok: false, error: 'TARGET_NOT_RENDERED' };
  }
  const token = ++effectEpoch;
  for (const id of ids) {
    if (token !== effectEpoch) return { ok: false, cancelled: true };
    if (!(await ensureVisible(id))) continue;
    clearHighlights();
    highlightTargets([id], action.style);
    setCursor(id);
    await wait(clamp(Number(action.stepMs) || 650, 300, 3000)).catch(() => {});
  }
  return { ok: true, targetIds: ids };
}

async function applySpotlight(action) {
  const visible = action.visibleOnly
    ? targetIsVisible(resolveElement(effectiveId(action.targetId)))
    : await ensureVisible(action.targetId);
  if (!visible) return { ok: false, error: 'TARGET_NOT_RENDERED' };
  clearHighlights();
  clearSpotlight();
  const targetElement = resolveElement(effectiveId(action.targetId));
  if (!targetElement) return { ok: false, error: 'TARGET_NOT_RENDERED' };
  const element = emphasisElement(action.targetId, targetElement) || targetElement;
  spotlightId = action.targetId;
  spotlightElement = element;
  element.classList.add('ai-spotlight-target');
  setCursor(action.targetId);
  sync();
  return { ok: true, targetId: action.targetId };
}

function tooltipText(target) {
  return target?.description || target?.label || '';
}

function showTooltip(id, text = '') {
  if (!dom?.tooltip) return;
  const element = resolveElement(effectiveId(id));
  if (!element || !targetIsVisible(element)) return;
  tooltipId = id;
  dom.tooltip.textContent = text || tooltipText(getTarget(id)) || 'Nupa';
  dom.tooltip.hidden = false;
  positionTooltip(element);
}

function hideTooltip() {
  tooltipId = null;
  if (dom?.tooltip) dom.tooltip.hidden = true;
}

function positionTooltip(element) {
  if (!dom?.tooltip || dom.tooltip.hidden) return;
  const rect = element.getBoundingClientRect();
  const tip = dom.tooltip.getBoundingClientRect();
  const left = clamp(rect.left + rect.width / 2 - tip.width / 2, 10, innerWidth - tip.width - 10);
  let top = rect.top - tip.height - 10;
  if (top < 10) top = rect.bottom + 10;
  dom.tooltip.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
}

function textHighlightRect() {
  const rects = [];
  for (const entry of textHighlights) {
    for (const element of entry.elements) {
      if (!targetIsVisible(element)) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) rects.push(rect);
    }
  }
  if (!rects.length) return null;
  const left = Math.min(...rects.map((rect) => rect.left));
  const top = Math.min(...rects.map((rect) => rect.top));
  const right = Math.max(...rects.map((rect) => rect.right));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function narrationBlockRect() {
  const rects = [];
  for (const entry of textHighlights) {
    const block = entry.range?.startContainer?.parentElement
      ?.closest('p, li, h1, h2, h3, h4, blockquote, figcaption');
    if (!block || !targetIsVisible(block)) continue;
    const rect = block.getBoundingClientRect();
    if (rect.width * rect.height < innerWidth * innerHeight * 0.6) rects.push(rect);
  }
  if (!rects.length) return null;
  const left = Math.min(...rects.map((rect) => rect.left));
  const top = Math.min(...rects.map((rect) => rect.top));
  const right = Math.max(...rects.map((rect) => rect.right));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function focusedRect() {
  const rects = [];
  const push = (element) => {
    if (!element || !targetIsVisible(element)) return;
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) rects.push(rect);
  };
  const textRect = textHighlightRect();
  if (textRect) {
    rects.push(textRect);
    // Keep the quoted passage readable inside its paragraph instead of
    // dimming everything except a single phrase.
    const blockRect = narrationBlockRect();
    if (blockRect) rects.push(blockRect);
  } else {
    if (spotlightElement) push(spotlightElement);
    if (!rects.length) for (const element of highlights.values()) push(element);
    if (!rects.length) document.querySelectorAll('.pw-flow-node.ai-highlight, .pw-flow-node.ai-flow-trace').forEach(push);
    if (!rects.length && cursorId) push(resolveElement(effectiveId(cursorId)));
  }
  if (!rects.length) return null;
  const left = Math.min(...rects.map((rect) => rect.left));
  const top = Math.min(...rects.map((rect) => rect.top));
  const right = Math.max(...rects.map((rect) => rect.right));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  const width = right - left;
  const height = bottom - top;
  // A spotlight that covers most of the viewport would dim nothing useful.
  if (width * height > innerWidth * innerHeight * 0.78) return null;
  return { left, top, right, bottom, width, height };
}

function syncCaption() {
  if (!dom?.caption) return;
  dom.caption.hidden = !captionText;
  if (dom.captionText && dom.captionText.textContent !== captionText) dom.captionText.textContent = captionText;
  if (!captionText) return;
  const rect = textHighlightRect() || focusedRect();
  const cap = dom.caption.getBoundingClientRect();
  const left = clamp(rect ? rect.left + rect.width / 2 - cap.width / 2 : innerWidth / 2 - cap.width / 2,
    10, Math.max(10, innerWidth - cap.width - 10));
  const dockTop = document.getElementById('ainourPill')?.getBoundingClientRect().top;
  const safeBottom = Math.min(innerHeight - 12, Number.isFinite(dockTop) && dockTop > 0 ? dockTop - 12 : innerHeight);
  let top = safeBottom - cap.height;
  if (rect) {
    top = rect.bottom + 18;
    if (top + cap.height > safeBottom) top = Math.max(10, rect.top - cap.height - 18);
  }
  dom.caption.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
}

function showCaption(text) {
  captionText = String(text || '').trim().slice(0, 120);
  syncCaption();
}

function syncDim() {
  if (!dom?.dim) return;
  const rect = presentation.active && !presentation.paused ? focusedRect() : null;
  dom.dim.hidden = !rect;
  if (!rect) return;
  const pad = 12;
  const left = clamp(rect.left - pad, 0, innerWidth);
  const top = clamp(rect.top - pad, 0, innerHeight);
  const right = clamp(rect.right + pad, 0, innerWidth);
  const bottom = clamp(rect.bottom + pad, 0, innerHeight);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  const set = (element, style) => Object.assign(element.style, style);
  set(dom.dimPanels.top, { left: '0px', top: '0px', width: `${innerWidth}px`, height: `${top}px` });
  set(dom.dimPanels.bottom, { left: '0px', top: `${bottom}px`, width: `${innerWidth}px`, height: `${Math.max(0, innerHeight - bottom)}px` });
  set(dom.dimPanels.left, { left: '0px', top: `${top}px`, width: `${left}px`, height: `${height}px` });
  set(dom.dimPanels.right, { left: `${right}px`, top: `${top}px`, width: `${Math.max(0, innerWidth - right)}px`, height: `${height}px` });
  set(dom.dimRing, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
}

async function applyHover(action) {
  if (!(await ensureVisible(action.targetId))) return { ok: false, error: 'TARGET_NOT_RENDERED' };
  clearHover();
  const element = resolveElement(effectiveId(action.targetId));
  if (!element) return { ok: false, error: 'TARGET_NOT_RENDERED' };
  hoverId = action.targetId;
  element.classList.add('ai-hover');
  setCursor(action.targetId);
  const target = buildTargets().find((item) => item.id === action.targetId);
  if (action.showTooltip !== false) {
    if (target?.kind === 'flow-node' && app?.showFlowNode) {
      await app.showFlowNode(target.project.id, target.nodeId);
    } else {
      showTooltip(action.targetId);
    }
  }
  return { ok: true, targetId: action.targetId };
}

async function applyExpand(action) {
  const target = buildTargets().find((item) => item.id === action.targetId);
  if (!target) return { ok: false, error: 'UNKNOWN_TARGET' };
  if (target.kind === 'project-card') {
    await app.openProject(target.project.id);
    return { ok: true, targetId: action.targetId };
  }
  if (target.kind === 'main-card') {
    const card = target.id.split(':')[1];
    await app.navigateTo(card === 'profile' ? 'me' : card);
    return { ok: true, targetId: action.targetId };
  }
  if (target.kind === 'flow-node') {
    await app.openProjectFlow(target.project.id, target.nodeId);
    await app.showFlowNode(target.project.id, target.nodeId);
    return { ok: true, targetId: action.targetId };
  }
  if (target.kind === 'journey-tab' || target.kind === 'journey-chapter') {
    await app.openJourneyChapter(target.chapter.id);
    return { ok: true, targetId: action.targetId };
  }
  if (target.kind === 'project') {
    await app.openProject(target.project.id);
    return { ok: true, targetId: action.targetId };
  }
  if (['project-overview', 'project-text', 'project-contribution', 'project-hero', 'project-tag', 'journey-chapter', 'journey-text', 'journey-chip'].includes(target.kind)) {
    if (!(await ensureVisible(action.targetId))) return { ok: false, error: 'TARGET_NOT_RENDERED' };
    return { ok: true, targetId: action.targetId };
  }
  return { ok: false, error: 'NO_EXPANDED_STATE' };
}

async function applyCollapse(action) {
  const target = buildTargets().find((item) => item.id === action.targetId);
  if (!target) return { ok: false, error: 'UNKNOWN_TARGET' };
  if (target.kind === 'flow-node') {
    app.clearFlowNode?.();
    clearHover();
    return { ok: true, targetId: action.targetId };
  }
  if (target.kind === 'flow') {
    app.closeProjectFlow?.();
    clearEffects();
    return { ok: true, targetId: action.targetId };
  }
  return { ok: false, error: 'NO_COLLAPSED_STATE' };
}

function setCursorPosition(element) {
  if (!dom?.cursor) return;
  let x = null;
  let y = null;
  const scan = cursorSweep === null ? null : cursorOrigin ? Math.max(0, (cursorSweep - .3) / .7) : cursorSweep;
  if (cursorRange) {
    const rects = visibleTextRects(cursorRange);
    const progress = scan === null ? 0.5 : scan * rects.length;
    const line = Math.min(rects.length - 1, Math.floor(progress));
    const rect = rects[line];
    if (rect) {
      x = rect.left + rect.width * (progress - line);
      y = rect.top + rect.height * 0.82;
    }
  }
  if (x === null && cursorPoint) {
    x = cursorPoint.x;
    y = cursorPoint.y;
  }
  if (x === null && cursorId && cursorLocation && !targetIsVisible(element)) {
    // Scrolling can take the cited passage offscreen without leaving its page.
    ({ x, y } = cursorLocation);
  }
  if (!element && x === null) {
    dom.cursor.hidden = true;
    return;
  }
  if (x === null) {
    if (!targetIsVisible(element)) {
      dom.cursor.hidden = true;
      return;
    }
    const heading = element.matches('h1, h2, h3, h4') ? element : element.querySelector('h1, h2, h3, h4');
    const rect = (heading && targetIsVisible(heading) ? heading : element).getBoundingClientRect();
    x = scan === null ? rect.left + Math.min(12, rect.width / 2)
      : rect.left + Math.min(12, rect.width * .12) + Math.min(rect.width * .55, 130) * scan;
    y = rect.top + Math.min(18, rect.height / 2);
  }
  if (cursorOrigin && cursorSweep < .3) {
    const glide = cursorSweep / .3;
    x = cursorOrigin.x + (x - cursorOrigin.x) * glide;
    y = cursorOrigin.y + (y - cursorOrigin.y) * glide;
  }
  x = clamp(x, 16, innerWidth - 16);
  y = clamp(y, 16, innerHeight - 16);
  const dock = document.getElementById('ainourPill')?.getBoundingClientRect();
  if (dock && dock.width > 0 && dock.height > 0 &&
      x >= dock.left - 10 && x <= dock.right + 10 && y >= dock.top - 10 && y <= dock.bottom + 10) {
    dom.cursor.hidden = true;
    return;
  }
  const rootStyle = getComputedStyle(document.documentElement);
  const visualTop = Number.parseFloat(rootStyle.getPropertyValue('--app-visual-top')) || 0;
  const visualHeight = Number.parseFloat(rootStyle.getPropertyValue('--app-visual-height')) || innerHeight;
  if (y < visualTop + 6 || y > visualTop + visualHeight - 6) {
    dom.cursor.hidden = true;
    return;
  }
  dom.cursor.hidden = false;
  cursorLocation = { x, y };
  dom.cursor.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  dom.cursor.dataset.label = cursorLabel || 'Nupa';
  dom.cursor.dataset.mode = cursorRange ? 'text' : 'target';
  dom.cursor.toggleAttribute('data-sweeping', cursorSweep !== null && cursorSweep < 1);
  const label = dom.cursor.querySelector('.ai-pres-cursor-label');
  if (label) label.textContent = cursorLabel || 'Nupa';
}

function drawCompareConnector() {
  if (!dom?.connectors || compareIds.length !== 2) return;
  const a = resolveElement(effectiveId(compareIds[0]));
  const b = resolveElement(effectiveId(compareIds[1]));
  if (!a || !b || !targetIsVisible(a) || !targetIsVisible(b)) return;
  const ar = a.getBoundingClientRect();
  const br = b.getBoundingClientRect();
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  line.setAttribute('x1', String(ar.left + ar.width / 2));
  line.setAttribute('y1', String(ar.top + ar.height / 2));
  line.setAttribute('x2', String(br.left + br.width / 2));
  line.setAttribute('y2', String(br.top + br.height / 2));
  line.setAttribute('class', 'ai-pres-compare-line');
  dom.connectors.appendChild(line);
}

async function applyCompare(action) {
  const ids = action.targetIds || [];
  if (ids.length !== 2) return { ok: false, error: 'TWO_TARGETS_REQUIRED' };
  for (const id of ids) if (!(await ensureVisible(id))) return { ok: false, error: 'TARGET_NOT_RENDERED' };
  clearEffects();
  compareIds = ids;
  highlightTargets(ids, 'emphasis');
  setCursor(ids[0]);
  if (dom?.connectors) dom.connectors.replaceChildren();
  drawCompareConnector();
  if (action.label) showTooltip(ids[0], action.label);
  return { ok: true, targetIds: ids };
}

function findFlowPath(projectId, from, to) {
  return flowLinkElement(projectId, { from, to });
}

function animatePathPulse(path) {
  if (!path || !path.parentNode) return;
  removePulse();
  const token = ++pulseToken;
  const length = path.getTotalLength();
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('r', '3.4');
  dot.setAttribute('class', 'ai-flow-pulse');
  path.parentNode.appendChild(dot);
  const start = performance.now();
  const tick = (now) => {
    if (token !== pulseToken || !dot.isConnected) return;
    const phase = ((now - start) % 1700) / 1700;
    const point = path.getPointAtLength(length * phase);
    dot.setAttribute('cx', String(point.x));
    dot.setAttribute('cy', String(point.y));
    pulseFrame = requestAnimationFrame(tick);
  };
  pulseFrame = requestAnimationFrame(tick);
}

async function applyTraceConnection(action) {
  const epoch = effectEpoch;
  const surface = activeFlowSurface();
  const mapSurface = surface?.dataset.flowSurface === 'map';
  if (surface?.dataset.flowSurface === 'steps') {
    const targetId = `flow-node:${action.projectId}:${action.to}`;
    if (!(await ensureVisible(targetId))) return { ok: false, error: 'TARGET_NOT_RENDERED' };
    clearFlowTraceClasses();
    clearHighlights();
    if (!action.keepSpotlight) clearSpotlight();
    highlightTargets([targetId], 'glow');
    setCursor(action.cursorTargetId || targetId);
    return { ok: true, projectId: action.projectId, from: action.from, to: action.to, surface: 'steps' };
  }
  if (!mapSurface && !(await ensureVisible(`flow-node:${action.projectId}:${action.from}`))) {
    return { ok: false, error: 'TARGET_NOT_RENDERED' };
  }
  await nextFrame();
  if (epoch !== effectEpoch) return { ok: false, error: 'CANCELLED' };
  clearFlowTraceClasses();
  const linkId = `flow-link:${action.projectId}:${action.from}->${action.to}`;
  await waitForTarget(linkId, 900);
  if (epoch !== effectEpoch) return { ok: false, error: 'CANCELLED' };
  const path = findFlowPath(action.projectId, action.from, action.to);
  if (!path) return { ok: false, error: 'UNKNOWN_CONNECTION' };
  clearHighlights();
  if (!action.keepSpotlight) clearSpotlight();
  if (!mapSurface) await ensureVisible(`flow-node:${action.projectId}:${action.to}`);
  if (epoch !== effectEpoch) return { ok: false, error: 'CANCELLED' };
  highlightTargets([`flow-node:${action.projectId}:${action.from}`, `flow-node:${action.projectId}:${action.to}`, `flow-link:${action.projectId}:${action.from}->${action.to}`], 'glow');
  path.classList.add('ai-flow-trace');
  setCursor(action.cursorTargetId || `flow-node:${action.projectId}:${action.from}`);
  animatePathPulse(path);
  return { ok: true, projectId: action.projectId, from: action.from, to: action.to };
}

async function applyTraceWorkflow(action) {
  const epoch = effectEpoch;
  if (action.caption) showCaption(action.caption);
  const project = projectById(action.projectId);
  if (!project?.flow) return { ok: false, error: 'UNKNOWN_PROJECT' };
  if (action.overview) {
    app?.showFlowOverview?.();
    await nextFrame();
    if (epoch !== effectEpoch) return { ok: false, error: 'CANCELLED' };
  }
  clearFlowTraceClasses();
  const first = action.nodeIds?.[0] || project.flow.nodes[0]?.id;
  const surface = activeFlowSurface();
  if (surface?.dataset.flowSurface === 'steps') {
    clearHighlights();
    clearSpotlight();
    const visibleNodeIds = [...new Set(action.nodeIds?.length ? action.nodeIds : project.flow.nodes.map((node) => node.id))]
      .filter((nodeId) => {
        const element = flowNodeElement(project.id, nodeId);
        return element && inViewport(element);
      })
      .slice(0, 2)
      .map((nodeId) => `flow-node:${project.id}:${nodeId}`);
    if (visibleNodeIds.length) highlightTargets(visibleNodeIds, 'emphasis');
    const activeStep = surface.querySelector('.pw-flow-step-toggle.is-active');
    const activeId = activeStep?.dataset.flowNode ? `flow-node:${project.id}:${activeStep.dataset.flowNode}` : null;
    setCursor(visibleNodeIds[0] || activeId);
    return { ok: true, projectId: project.id, mode: action.mode, nodes: visibleNodeIds, surface: 'steps' };
  }
  if (surface?.dataset.flowSurface !== 'map' && !action.preserveViewport && first &&
      !(await ensureVisible(`flow-node:${project.id}:${first}`))) {
    return { ok: false, error: 'TARGET_NOT_RENDERED' };
  }
  await nextFrame();
  if (epoch !== effectEpoch) return { ok: false, error: 'CANCELLED' };
  clearHighlights();
  clearSpotlight();
  const nodeIds = new Set(action.nodeIds?.length ? action.nodeIds : project.flow.nodes.map((node) => node.id));
  const links = project.flow.connections.filter((connection) => {
    if (action.mode === 'branch') return connection.kind === 'branch' || connection.kind === 'conditional' || connection.kind === 'shortcut';
    if (action.mode === 'all') return true;
    return nodeIds.has(connection.from) && nodeIds.has(connection.to);
  });
  const targets = [
    ...[...nodeIds].map((nodeId) => `flow-node:${project.id}:${nodeId}`),
    ...links.map((connection) => `flow-link:${project.id}:${connection.from}->${connection.to}`)
  ];
  highlightTargets(targets, action.mode === 'branch' ? 'emphasis' : 'glow', { force: action.preserveViewport === true || action.mode === 'all' });
  links.slice(0, 3).forEach((connection) => document.querySelector(`#projectFlow .pw-flow-link[data-from="${connection.from}"][data-to="${connection.to}"]`)?.classList.add('ai-flow-trace'));
  setCursor(`flow-node:${project.id}:${first}`);
  const firstLink = links[0] && findFlowPath(project.id, links[0].from, links[0].to);
  if (firstLink) animatePathPulse(firstLink);
  if (action.overview && !isReducedMotion()) {
    const landmarks = project.flow.nodes.filter(({ id }) => nodeIds.has(id));
    for (const [index, node] of [landmarks[Math.floor(landmarks.length / 2)], landmarks.at(-1)].entries()) {
      if (!node || node.id === first) continue;
      const timer = setTimeout(() => {
        workflowCueTimers = workflowCueTimers.filter((item) => item !== timer);
        if (epoch === effectEpoch) setCursor(`flow-node:${project.id}:${node.id}`);
      }, 1300 * (index + 1));
      workflowCueTimers.push(timer);
    }
  }
  return { ok: true, projectId: project.id, mode: action.mode, nodes: [...nodeIds], links: links.length };
}

async function applyZoom(action) {
  const epoch = effectEpoch;
  const target = buildTargets().find((item) => item.id === action.targetId);
  if (!target || !['flow', 'flow-node', 'flow-link'].includes(target.kind)) return { ok: false, error: 'ZOOM_UNSUPPORTED' };
  if (activeFlowSurface()?.dataset.flowSurface === 'steps') {
    const currentNodeId = app?.getStatus?.()?.context?.project?.nodeId;
    const nodeId = target.kind === 'flow-node' ? target.nodeId :
      target.kind === 'flow-link' ? target.from :
        currentNodeId || target.project?.flow?.nodes?.[0]?.id;
    const focusedId = nodeId ? `flow-node:${target.project.id}:${nodeId}` : null;
    if (focusedId && !(await ensureVisible(focusedId))) return { ok: false, error: 'TARGET_NOT_RENDERED' };
    if (focusedId) {
      clearHighlights();
      highlightTargets([focusedId], 'glow');
      setCursor(focusedId);
    }
    return { ok: true, targetId: focusedId || action.targetId, surface: 'steps', cameraSkipped: true };
  }
  const mapSurface = activeFlowSurface()?.dataset.flowSurface === 'map';
  if (!mapSurface && !(await ensureVisible(action.targetId))) return { ok: false, error: 'TARGET_NOT_RENDERED' };
  await nextFrame();
  if (epoch !== effectEpoch) return { ok: false, error: 'CANCELLED' };
  const canvas = document.querySelector('#projectFlow .pw-flow-map-view .pw-flow-canvas');
  const element = resolveElement(effectiveId(action.targetId));
  if (!canvas || !element) return { ok: false, error: 'ZOOM_UNSUPPORTED' };
  const requestedScale = clamp(Number(action.scale) || 1.35, 0.12, 2.5);
  const touchMap = matchMedia('(pointer: coarse), (max-width: 760px), (max-width: 1000px) and (max-height: 500px)').matches;
  const currentScale = Number(app?.getFlowScale?.()) || 1;
  const scale = touchMap
    ? Math.max(currentScale, Math.min(requestedScale, currentScale * 1.18))
    : requestedScale;
  if (app?.setFlowZoom) {
    if (!app.setFlowZoom(scale, action.targetId)) return { ok: false, error: 'ZOOM_UNSUPPORTED' };
  } else {
    const canvasRect = canvas.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const originX = target.kind === 'flow' ? 0 : clamp(rect.left + rect.width / 2 - canvasRect.left, 0, canvasRect.width);
    const originY = target.kind === 'flow' ? 0 : clamp(rect.top + rect.height / 2 - canvasRect.top, 0, canvasRect.height);
    canvas.style.transformOrigin = `${originX}px ${originY}px`;
    canvas.style.transform = `scale(${scale})`;
    canvas.classList.add('ai-zoomed');
  }
  zoomState = { scale, targetId: action.targetId };
  setCursor(action.targetId);
  scheduleSync();
  return { ok: true, targetId: action.targetId, scale };
}

function applyScroll(action) {
  return ensureVisible(action.targetId).then((ok) => ok ? { ok: true, targetId: action.targetId } : { ok: false, error: 'TARGET_NOT_RENDERED' });
}

async function applyPresentation(action) {
  if (action.type === 'presentationStart' || action.type === 'presentationStep') {
    if (!action.preserveVisuals) clearEffects();
    presentation = {
      active: true,
      paused: action.type === 'presentationStep' ? presentation.paused : false,
      projectId: action.projectId || presentation.projectId || null,
      nodeId: action.nodeId || action.startNodeId || null,
      stepIndex: Number(action.stepIndex) || 0,
      totalSteps: Number(action.totalSteps) || 0,
      label: action.label || presentation.label || ''
    };
    return { ok: true };
  }
  if (action.type === 'presentationPause') {
    presentation = {
      ...presentation,
      paused: true,
      ...(action.projectId ? { projectId: action.projectId } : {}),
      ...(action.nodeId !== undefined ? { nodeId: action.nodeId } : {}),
      ...(action.stepIndex !== undefined ? { stepIndex: Number(action.stepIndex) || 0 } : {}),
      ...(action.totalSteps !== undefined ? { totalSteps: Number(action.totalSteps) || 0 } : {}),
      ...(action.label ? { label: action.label } : {})
    };
    if (dom?.dim) dom.dim.hidden = true;
    if (dom?.caption) dom.caption.hidden = true;
    return { ok: true, paused: true };
  }
  if (action.type === 'presentationResume') {
    presentation.paused = false;
    sync();
    return { ok: true, paused: false };
  }
  if (action.type === 'presentationEnd') {
    presentation = { active: false, paused: false, projectId: null, nodeId: null, stepIndex: 0, totalSteps: 0, label: '' };
    clearEffects();
    return { ok: true };
  }
  return { ok: false, error: 'UNKNOWN_PRESENTATION_ACTION' };
}

async function applyAction(action) {
  ensureDom();
  if (!action || typeof action !== 'object') return { ok: false, error: 'INVALID_ACTION' };
  if (action.type.startsWith('presentation')) return applyPresentation(action);
  if (action.type === 'followNarration' || action.type === 'guideNarration') return followNarration(action);
  if (!['clearVisualEffects', 'resetZoom'].includes(action.type)) cancelPending();
  if (action.type === 'clearVisualEffects') { clearEffects(); return { ok: true }; }
  if (action.type === 'resetZoom') { clearZoom(); return { ok: true }; }
  if (action.type === 'highlightElement') return applyHighlight(action);
  if (action.type === 'spotlightElement') return applySpotlight(action);
  if (action.type === 'hoverElement') return applyHover(action);
  if (action.type === 'expandElement') return applyExpand(action);
  if (action.type === 'collapseElement') return applyCollapse(action);
  if (action.type === 'pointToElement') {
    const visible = action.visibleOnly
      ? targetIsVisible(resolveElement(effectiveId(action.targetId)))
      : await ensureVisible(action.targetId);
    if (!visible) return { ok: false, error: 'TARGET_NOT_RENDERED' };
    setCursor(action.targetId, action.label || '');
    return { ok: true, targetId: action.targetId };
  }
  if (action.type === 'scrollToElement') return applyScroll(action);
  if (action.type === 'zoomToElement') return applyZoom(action);
  if (action.type === 'compareElements') return applyCompare(action);
  if (action.type === 'traceConnection') return applyTraceConnection(action);
  if (action.type === 'traceWorkflow') return applyTraceWorkflow(action);
  return { ok: false, error: 'UNSUPPORTED_ACTION' };
}

function scheduleSync() {
  if (syncFrame) return;
  syncFrame = requestAnimationFrame(() => {
    syncFrame = null;
    sync();
  });
}

function sync() {
  if (!dom) return;
  syncTextHighlights();
  for (const [id, element] of highlights) {
    if (!element.isConnected) {
      const replacement = resolveElement(effectiveId(id));
      if (replacement) highlights.set(id, replacement);
      else highlights.delete(id);
    }
  }
  setCursorPosition(cursorId ? resolveElement(effectiveId(cursorId)) : null);
  positionKeyPhrase();
  syncDim();
  syncCaption();
  if (tooltipId) {
    const element = resolveElement(effectiveId(tooltipId));
    if (element) positionTooltip(element); else hideTooltip();
  }
  if (compareIds.length === 2 && dom.connectors) {
    dom.connectors.replaceChildren();
    drawCompareConnector();
  }
}

function ensureDom() {
  if (dom) return dom;
  const layer = document.createElement('div');
  layer.className = 'ai-pres-layer';
  layer.innerHTML = `
    <div class="ai-pres-dim" aria-hidden="true" hidden>
      <span class="ai-pres-dim-panel" data-side="top"></span>
      <span class="ai-pres-dim-panel" data-side="bottom"></span>
      <span class="ai-pres-dim-panel" data-side="left"></span>
      <span class="ai-pres-dim-panel" data-side="right"></span>
      <span class="ai-pres-dim-ring"></span>
    </div>
    <svg class="ai-pres-connectors" aria-hidden="true"></svg>
    <div class="ai-pres-cursor" aria-hidden="true" hidden><span class="ai-pres-pointer" aria-hidden="true"></span><span class="ai-pres-cursor-ring"></span><span class="ai-pres-cursor-dot"></span><span class="ai-pres-cursor-label">Nupa</span></div>
    <div class="ai-pres-key-phrase" aria-hidden="true" hidden></div>
    <div class="ai-pres-caption" role="status" aria-live="polite" hidden><span class="ai-pres-caption-kicker">Nupa</span><span class="ai-pres-caption-text"></span></div>
    <div class="ai-pres-tooltip" role="status" aria-live="polite" hidden></div>`;
  document.body.appendChild(layer);
  dom = {
    layer,
    dim: layer.querySelector('.ai-pres-dim'),
    dimPanels: {
      top: layer.querySelector('.ai-pres-dim-panel[data-side="top"]'),
      bottom: layer.querySelector('.ai-pres-dim-panel[data-side="bottom"]'),
      left: layer.querySelector('.ai-pres-dim-panel[data-side="left"]'),
      right: layer.querySelector('.ai-pres-dim-panel[data-side="right"]')
    },
    dimRing: layer.querySelector('.ai-pres-dim-ring'),
    connectors: layer.querySelector('.ai-pres-connectors'),
    cursor: layer.querySelector('.ai-pres-cursor'),
    keyPhrase: layer.querySelector('.ai-pres-key-phrase'),
    caption: layer.querySelector('.ai-pres-caption'),
    captionText: layer.querySelector('.ai-pres-caption-text'),
    tooltip: layer.querySelector('.ai-pres-tooltip')
  };
  const refresh = () => scheduleSync();
  addEventListener('scroll', refresh, { capture: true, passive: true });
  addEventListener('resize', refresh, { passive: true });
  addEventListener('pointermove', () => {
    if (cursorId || textHighlights.length) scheduleSync();
  }, { passive: true });
  document.addEventListener('transitionend', refresh, true);
  document.addEventListener('animationend', refresh, true);
  return dom;
}

export function createPresentationController(options = {}) {
  app = options;
  return {
    getTargets,
    getTarget(id) {
      const target = getTarget(id);
      return target ? { ...target, visible: targetIsVisible(target.element?.()) } : null;
    },
    getTargetForElement,
    applyAction,
    cancelPending,
    clearEffects,
    waitForTarget,
    ensureVisible,
    getState: () => ({ presentation: { ...presentation }, effects: { highlights: [...highlights.keys()], spotlight: spotlightId, cursor: cursorId, compare: [...compareIds], zoom: zoomState } }),
    sync,
    isActive: () => presentation.active
  };
}
