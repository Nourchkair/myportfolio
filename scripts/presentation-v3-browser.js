const checks = [];
const check = (name, pass, detail = {}) => checks.push({ name, pass: Boolean(pass), detail });
const p = await openTab('http://127.0.0.1:8771/?ainour=dev&v=' + Date.now());
await p.setViewportSize({ width: 1440, height: 900 });
await p.waitForFunction(() => Boolean(window.NourOS), { timeout: 30000 });
await p.waitForSelector('#introChoices [data-explore="independent"]', { timeout: 20000 });
await p.locator('[data-explore="independent"]').click();
await p.waitForFunction(() => document.body.classList.contains('ready'), { timeout: 20000 });
await p.waitForTimeout(500);
await p.evaluate(() => {
  localStorage.setItem('ainour:locale', 'en');
  document.documentElement.dataset.ainourLocale = 'en';
  document.dispatchEvent(new CustomEvent('ainour:locale', { detail: { locale: 'en' } }));
});

const initialTargets = await p.evaluate(() => window.NourOS.getPresentationTargets({ visibleOnly: true }).targets.map((target) => target.id));
check('visible target registry exposes approved home targets', initialTargets.includes('main-card:projects') && initialTargets.includes('section:home'), { initialTargets });

const start = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'presentationStart', projectId: 'acquisition', stepIndex: 1, totalSteps: 9, label: 'Customer Acquisition' }));
check('presentation state starts without a bottom bar', start.ok === true && await p.evaluate(() => window.NourOS.getPresentationState().presentation.active), { start });
const presentationBranding = await p.evaluate(() => ({
  cursorPointer: Boolean(document.querySelector('.ai-pres-cursor .ai-pres-pointer')),
  cursorExtras: document.querySelectorAll('.ai-pres-cursor-label, .ai-pres-cursor-ring, .ai-pres-cursor-dot').length,
  hasBottomBar: Boolean(document.querySelector('.ai-pres-bar'))
}));
check('presentation layer uses a single glowing cursor and no bottom bar',
  presentationBranding.cursorPointer && presentationBranding.cursorExtras === 0 && presentationBranding.hasBottomBar === false,
  presentationBranding);

const deck = await p.evaluate(async () => {
  await window.NourOS.showProjectCard('acquisition');
  await new Promise((resolve) => setTimeout(resolve, 450));
  return window.NourOS.getPresentationTargets({ visibleOnly: true }).targets.map((target) => target.id);
});
check('project card and tags use stable semantic ids', deck.includes('project-card:acquisition') && deck.includes('project-card:acquisition:tag:sales-strategy'), { deck });

const multi = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'highlightElement', targetIds: ['project-card:acquisition', 'project-card:acquisition:tag:sales-strategy'], style: 'glow' }));
const multiState = await p.evaluate(() => ({ highlights: document.querySelectorAll('.ai-highlight').length, effectHighlights: window.NourOS.getPresentationState().effects.highlights, cursor: !document.querySelector('.ai-pres-cursor').hidden }));
check('multiple simultaneous targets share a surface glow and cursor', multi.ok === true && multiState.effectHighlights.length === 2 && multiState.highlights >= 1 && multiState.cursor === true, { multi, multiState });

const spotlight = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'spotlightElement', targetId: 'project-card:acquisition', dim: 0.6 }));
const spotlightState = await p.evaluate(() => ({ spotlight: Boolean(document.querySelector('.ai-spotlight-target')), cursor: !document.querySelector('.ai-pres-cursor').hidden }));
check('spotlight isolates a target on its own surface', spotlight.ok === true && spotlightState.spotlight === true && spotlightState.cursor === true, { spotlight, spotlightState });

const stableText = await p.evaluate(async () => {
  const all = window.NourOS.getPresentationTargets({ visibleOnly: false, limit: 240 }).targets;
  const target = all.find((item) => item.id.startsWith('project-text:acquisition:what:'));
  if (!target) return { target: null };
  const result = await window.NourOS.applyPresentationAction({ type: 'highlightElement', targetId: target.id, style: 'glow' });
  await new Promise((resolve) => setTimeout(resolve, 250));
  return { target, result, highlighted: document.querySelectorAll('.ai-highlight').length };
});
check('paragraph targets use stable semantic ids and resolve', stableText.target?.id.startsWith('project-text:acquisition:what:') && /^[a-z0-9-]+$/.test(stableText.target.id.split(':').at(-1)) && stableText.result?.ok === true && stableText.highlighted === 1, { stableText });

const focusBefore = await p.evaluate(async () => {
  await window.NourOS.openProject('acquisition');
  for (let index = 0; index < 20; index += 1) {
    if (!document.querySelector('#project')?.classList.contains('entering')) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  await new Promise((resolve) => setTimeout(resolve, 500));
  const target = document.querySelector('#projectGallery .pw-overview-contribution');
  const panel = target?.closest('.pw-window');
  const before = panel?.getBoundingClientRect().toJSON();
  const spotlight = await window.NourOS.applyPresentationAction({ type: 'spotlightElement', targetId: 'project-contribution:acquisition', dim: 0.42, focus: true });
  const highlight = await window.NourOS.applyPresentationAction({ type: 'highlightElement', targetId: 'project-contribution:acquisition', quote: 'I worked across the commercial logic and the demo/follow-up layer', style: 'glow', keepSpotlight: true });
  await new Promise((resolve) => setTimeout(resolve, 850));
  const targetAfter = document.querySelector('#projectGallery .pw-overview-contribution');
  const panelAfter = targetAfter?.closest('.pw-window');
  const panelRect = panelAfter?.getBoundingClientRect();
  const targetRect = targetAfter?.getBoundingClientRect();
  const stage = document.querySelector('#project .pw-stage');
  const canvas = document.querySelector('#project .pw-canvas');
  const panelStyle = panelAfter ? getComputedStyle(panelAfter) : null;
  const marks = [...document.querySelectorAll('.ai-text-highlight')].map((element) => element.getBoundingClientRect().toJSON());
  return {
    before,
    spotlight,
    highlight,
    panel: panelRect?.toJSON(),
    target: targetRect?.toJSON(),
    targetConnected: Boolean(targetAfter?.isConnected && panelAfter?.isConnected),
    targetInsidePanel: Boolean(panelRect && targetRect && targetRect.left >= panelRect.left - 1 && targetRect.right <= panelRect.right + 1 && targetRect.top >= panelRect.top - 1 && targetRect.bottom <= panelRect.bottom + 1),
    stageTransform: getComputedStyle(stage).transform,
    perspective: getComputedStyle(canvas).perspective,
    panelTransform: panelStyle?.transform,
    panelOpacity: panelStyle?.opacity,
    panelOutline: panelStyle?.outlineStyle,
    panelShadow: panelStyle?.boxShadow,
    panelSpotlight: Boolean(panelAfter?.classList.contains('ai-spotlight-target')),
    focusPanels: document.querySelectorAll('.ai-focus-panel').length,
    dimmed: document.querySelectorAll('.ai-focus-dim').length,
    marks,
    marksInsidePanel: Boolean(panelRect && marks.length && marks.every((mark) => mark.left >= panelRect.left - 8 && mark.right <= panelRect.right + 8 && mark.top >= panelRect.top - 8 && mark.bottom <= panelRect.bottom + 8))
  };
});
check(
  'panel emphasis keeps the panel stationary and visible',
  focusBefore.spotlight.ok === true
    && focusBefore.targetInsidePanel === true
    && Math.abs(focusBefore.panel.left - focusBefore.before.left) <= 1.5
    && Math.abs(focusBefore.panel.top - focusBefore.before.top) <= 1.5
    && Math.abs(focusBefore.panel.width - focusBefore.before.width) <= 1.5
    && Math.abs(focusBefore.panel.height - focusBefore.before.height) <= 1.5
    && focusBefore.panelTransform === 'none'
    && Number(focusBefore.panelOpacity) >= .99
    && focusBefore.panelOutline === 'none'
    && focusBefore.panelShadow !== 'none'
    && focusBefore.panelSpotlight === true
    && focusBefore.focusPanels === 0
    && focusBefore.dimmed === 0,
  { focusBefore }
);
check(
  'panel emphasis keeps text highlights aligned inside the panel',
  focusBefore.highlight.ok === true && focusBefore.marks.length > 0 && focusBefore.marksInsidePanel === true,
  { marks: focusBefore.marks, panel: focusBefore.panel }
);
const focusAfter = await p.evaluate(async (before) => {
  await window.NourOS.applyPresentationAction({ type: 'clearVisualEffects' });
  await new Promise((resolve) => setTimeout(resolve, 500));
  const target = document.querySelector('#projectGallery .pw-overview-contribution');
  const panel = target?.closest('.pw-window');
  const rect = panel?.getBoundingClientRect().toJSON();
  return {
    before,
    rect,
    transform: panel ? getComputedStyle(panel).transform : null,
    focusPanels: document.querySelectorAll('.ai-focus-panel').length,
    dimmed: document.querySelectorAll('.ai-focus-dim').length,
    active: Boolean(document.querySelector('.ai-focus-active')),
    marks: document.querySelectorAll('.ai-text-highlight').length,
    spotlightTargets: document.querySelectorAll('.ai-spotlight-target').length
  };
}, focusBefore.before);
check(
  'clearing panel emphasis restores the original layout',
  Math.abs(focusAfter.rect.left - focusAfter.before.left) <= 1.5
    && Math.abs(focusAfter.rect.top - focusAfter.before.top) <= 1.5
    && Math.abs(focusAfter.rect.width - focusAfter.before.width) <= 1.5
    && focusAfter.transform === 'none'
    && focusAfter.focusPanels === 0
    && focusAfter.dimmed === 0
    && focusAfter.active === false
    && focusAfter.marks === 0
    && focusAfter.spotlightTargets === 0,
  { focusAfter }
);

const flow = await p.evaluate(async () => {
  await window.NourOS.openProject('acquisition');
  await window.NourOS.openProjectFlow('acquisition', 'demo');
  await new Promise((resolve) => setTimeout(resolve, 600));
  return window.NourOS.getPresentationTargets({ visibleOnly: true, limit: 80 }).targets;
});
check('flow target registry exposes nodes and connections', flow.some((target) => target.kind === 'flow-node') && flow.some((target) => target.kind === 'flow-link'), { count: flow.length });

const hover = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'hoverElement', targetId: 'flow-node:acquisition:demo' }));
const hoverState = await p.evaluate(() => ({ tip: !document.querySelector('#projectFlowTip').hidden, hover: document.querySelectorAll('#projectFlow .ai-hover').length }));
check('hover reveals existing workflow tooltip', hover.ok === true && hoverState.tip === true && hoverState.hover === 1, { hover, hoverState });

const collapse = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'collapseElement', targetId: 'flow-node:acquisition:demo' }));
const collapsed = await p.evaluate(() => document.querySelector('#projectFlowTip').hidden === true && document.querySelectorAll('#projectFlow .ai-hover').length === 0);
check('collapse clears existing tooltip state', collapse.ok === true && collapsed === true, { collapse });

const trace = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'traceConnection', projectId: 'acquisition', from: 'demo', to: 'outreach' }));
const traceState = await p.evaluate(() => ({ highlighted: document.querySelectorAll('#projectFlow .ai-highlight').length, traced: document.querySelectorAll('#projectFlow .ai-flow-trace').length, pulse: document.querySelectorAll('.ai-flow-pulse').length }));
check('workflow connection trace animates real path', trace.ok === true && traceState.highlighted === 3 && traceState.traced === 1 && traceState.pulse === 1, { trace, traceState });

const compare = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'compareElements', targetIds: ['flow-node:acquisition:demo', 'flow-node:acquisition:outreach'], label: 'Demo vs outreach' }));
const compareState = await p.evaluate(() => ({ highlighted: document.querySelectorAll('#projectFlow .ai-highlight').length, connector: document.querySelectorAll('.ai-pres-compare-line').length, tooltip: document.querySelector('.ai-pres-tooltip')?.textContent }));
check('compare highlights two targets and draws connector', compare.ok === true && compareState.highlighted === 2 && compareState.connector === 1 && compareState.tooltip === 'Demo vs outreach', { compare, compareState });

const zoom = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'zoomToElement', targetId: 'flow-node:acquisition:demo', scale: 1.4 }));
const zoomState = await p.evaluate(() => ({ transform: document.querySelector('#projectFlow .pw-flow-canvas')?.style.transform, zoomed: document.querySelector('#projectFlow .pw-flow-canvas')?.classList.contains('ai-zoomed') }));
check('workflow zoom works', zoom.ok === true && zoomState.transform === 'scale(1.4)' && zoomState.zoomed === true, { zoom, zoomState });
const reset = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'resetZoom' }));
const resetState = await p.evaluate(() => document.querySelector('#projectFlow .pw-flow-canvas')?.style.transform === '');
check('workflow zoom resets', reset.ok === true && resetState === true, { reset });

const sequence = await p.evaluate(async () => {
  const promise = window.NourOS.applyPresentationAction({ type: 'highlightElement', targetIds: ['flow-node:acquisition:demo', 'flow-node:acquisition:outreach', 'flow-node:acquisition:nurture'], style: 'emphasis', sequence: true, stepMs: 300 });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const early = document.querySelectorAll('#projectFlow .ai-highlight').length;
  const result = await promise;
  const final = [...document.querySelectorAll('#projectFlow .ai-highlight')].map((element) => element.dataset.flowNode);
  return { result, early, final };
});
check('sequential highlighting advances and leaves the final target', sequence.result.ok === true && sequence.early === 1 && sequence.final.includes('nurture'), { sequence });

const cancel = await p.evaluate(async () => {
  const promise = window.NourOS.applyPresentationAction({ type: 'highlightElement', targetIds: ['flow-node:acquisition:demo', 'flow-node:acquisition:outreach'], style: 'emphasis', sequence: true, stepMs: 700 });
  await new Promise((resolve) => setTimeout(resolve, 200));
  window.NourOS.cancelPresentationActions();
  const result = await promise;
  return { result, highlights: document.querySelectorAll('#projectFlow .ai-highlight').length };
});
check('cancellation stops stale sequencing without wiping current context', cancel.result?.result?.cancelled === true && cancel.highlights === 1, { cancel });

const invalid = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'highlightElement', targetId: 'body > script' }));
check('invalid frontend target is rejected', invalid.ok === false, { invalid });

const clear = await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'clearVisualEffects' }));
const cleared = await p.evaluate(() => ({ highlights: document.querySelectorAll('.ai-highlight').length, cursorHidden: document.querySelector('.ai-pres-cursor').hidden, spotlightTargets: document.querySelectorAll('.ai-spotlight-target').length, active: window.NourOS.getPresentationState().presentation.active }));
check('clear effects preserves presentation state without a bottom bar', clear.ok === true && cleared.highlights === 0 && cleared.cursorHidden === true && cleared.spotlightTargets === 0 && cleared.active === true, { clear, cleared });

await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'presentationPause' }));
const paused = await p.evaluate(() => window.NourOS.getPresentationState().presentation.paused);
await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'presentationResume' }));
const resumed = await p.evaluate(() => !window.NourOS.getPresentationState().presentation.paused);
await p.evaluate(async () => window.NourOS.applyPresentationAction({ type: 'presentationEnd' }));
const ended = await p.evaluate(() => !window.NourOS.getPresentationState().presentation.active);
check('pause, resume and end controls update presentation state', paused && resumed && ended, { paused, resumed, ended });

await p.emulateMedia({ reducedMotion: 'reduce' });
const reduced = await p.evaluate(() => {
  const element = document.querySelector('.ai-highlight--emphasis');
  return { reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, transition: getComputedStyle(document.querySelector('.ai-pres-cursor')).transitionDuration, animation: element ? getComputedStyle(element).animationName : 'none' };
});
check('reduced motion disables presentation animation', reduced.reduced === true && (reduced.animation === 'none' || reduced.animation === ''), { reduced });

await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(300);
const mobile = await p.evaluate(async () => {
  await window.NourOS.applyPresentationAction({ type: 'presentationStart', projectId: 'acquisition', stepIndex: 1, totalSteps: 9, label: 'Customer Acquisition' });
  await window.NourOS.showProjectCard('acquisition');
  await new Promise((resolve) => setTimeout(resolve, 400));
  const pill = document.querySelector('#ainourPill').getBoundingClientRect();
  return { width: Math.round(pill.width), left: Math.round(pill.left), right: Math.round(pill.right), viewport: innerWidth, overflow: pill.left < 0 || pill.right > innerWidth, css: Boolean(document.querySelector('link[data-ainour-css]')), hasBottomBar: Boolean(document.querySelector('.ai-pres-bar')) };
});
check('mobile Nupa pill fits the viewport and no bottom bar exists', mobile.width > 0 && mobile.width <= mobile.viewport && mobile.overflow === false && mobile.hasBottomBar === false, { mobile });

const summary = {
  generatedAt: new Date().toISOString(),
  passed: checks.filter((item) => item.pass).length,
  failed: checks.filter((item) => !item.pass).length,
  total: checks.length,
  checks
};
console.log(JSON.stringify(summary, null, 2));
