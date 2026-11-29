const SELECTION_MAX = 320;
const LABEL_MAX = 80;
const DESCRIPTION_MAX = 160;
const INTERACTION_MAX_AGE_MS = 120_000;

function clean(value, max) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function fresh(item, now) {
  if (!item) return false;
  const at = Number(item.at) || 0;
  return !at || now - at <= INTERACTION_MAX_AGE_MS;
}

function interactionLine(type, item) {
  const id = clean(item.targetId, 160);
  const label = clean(item.label, LABEL_MAX);
  if (!id && !label) return '';
  if (id && label) return `${type}: ${id} (${label})`;
  return `${type}: ${id || label}`;
}

/**
 * Build the small, silent context delta sent during a Live session.
 *
 * The full portfolio grounding and system instruction are sent once when the
 * provider token is minted. Re-sending them on every hover/scroll invalidates
 * the preamble cache and is the main source of Live input-token spikes.
 */
export function buildContextDelta({
  section = '',
  route = '',
  project = null,
  chapter = null,
  presentation = null,
  interaction = null,
  navigationSource = 'visitor',
  now = Date.now()
} = {}) {
  const lines = [];
  const selection = interaction?.selection;
  if (selection?.text) {
    const target = clean(selection.targetId, 160);
    lines.push(`selection: "${clean(selection.text, SELECTION_MAX)}"${target ? ` @${target}` : ''}`);
  }

  const latest = (interaction?.recent || []).find((item) => item?.type && item.type !== 'selection' && fresh(item, now));
  if (latest) {
    const line = interactionLine(latest.type, latest);
    if (line) lines.push(line);
    const description = clean(latest.description, DESCRIPTION_MAX);
    if (description && (latest.type === 'click' || latest.type === 'focus')) lines.push(`about: ${description}`);
  }

  const location = [];
  if (project?.id) location.push(`project ${clean(project.title, LABEL_MAX) || project.id} (${project.id})`);
  if (project?.view) location.push(`view ${clean(project.view, 40)}`);
  if (project?.nodeId) {
    const node = clean(project.nodeTitle, LABEL_MAX);
    location.push(`node ${node ? `${node} (${project.nodeId})` : project.nodeId}`);
  }
  if (chapter?.id) location.push(`journey ${clean(chapter.title, LABEL_MAX) || chapter.id} (${chapter.id})`);
  if (location.length) lines.push(location.join('; '));
  if (route) lines.push(`route ${clean(route, 120)}`);
  else if (section) lines.push(`section ${clean(section, 40)}`);

  if (presentation?.active) {
    const progress = presentation.totalSteps
      ? ` ${Number(presentation.stepIndex) || 0}/${Number(presentation.totalSteps) || '?'}`
      : '';
    lines.push(`presentation${progress}${presentation.nodeId ? ` at ${clean(presentation.nodeId, 80)}` : ''}${presentation.paused ? ' paused' : ''}`);
  }
  if (navigationSource === 'assistant') lines.push('navigation: assistant');

  if (!lines.length) return { text: '', signature: '' };
  const text = `[Context — silent; do not answer]\n${lines.join('\n')}`;
  return { text, signature: text };
}

export function contextDeltaSignature(delta) {
  return typeof delta === 'string' ? delta : String(delta?.signature || '');
}
