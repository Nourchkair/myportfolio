import { validateToolCall } from './registry.js';

const plain = (value) => String(value || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
const topics = [
  ['acquisition', /\b(customer acquisition|acquisition (?:de|des|client)|prospection)\b/],
  ['h2ops', /\bdispatch\b/],
  ['communications', /\b(customer communications|communications? (?:avec les clients|clients?|ia)|ai (?:voice|sms) agent)\b/],
  ['knowledge', /\b(?:b\.?r\.?a\.?i\.?n|organizational knowledge|connaissances organisationnelles)\b/],
  ['safiy', /\bsafiy(?:-agent)?\b/]
];

export const VISUAL_INITIATIVE = 'Show portfolio evidence when it improves a substantive explanation, even without a command: a sales experience question can benefit from the relevant Journey chapter; a workflow question from one relevant project or step. Prefer one visible emphasis, then one relevant navigation if necessary. Simple facts and greetings stay conversational. A detailed walkthrough can start a presentation; a specific node should not. No movement if the visitor asks to stay on this page or reports browsing independently. Never translate visual initiative into external actions.';

export function visualIntent(message, context = {}) {
  const query = plain(message);
  if (/\b(don.t (?:show|navigate|move|open)|no (?:visuals|navigation)|without (?:showing|navigating)|stay here|ne (?:montrez|changez|quittez|naviguez) pas|sans (?:naviguer|ouvrir)|restez ici)\b/.test(query)) return { mode: 'conversation', noEffects: true };
  const visible = (id) => context.targets?.some((target) => target.id === id && target.visible === true);
  const resolved = (mode, name, args) => {
    const result = validateToolCall(name, args);
    return result.ok ? { mode, actions: result.actions || [result.action] } : { mode: 'conversation' };
  };
  if (/\b(this|that|ceci|cela|ca|cet element|cette etape)\b/.test(query) && /\b(how|explain|quoi|comment|expliquez|fonctionne)\b/.test(query)) {
    const reference = context.interaction?.selection || context.interaction?.click || context.interaction?.focus;
    if (reference?.targetId && visible(reference.targetId)) return resolved('emphasis', 'pointToElement', { targetId: reference.targetId });
  }
  const projects = topics.filter(([, alias]) => alias.test(query));
  const substantive = /\b(how|why|interesting|works?|explain|walkthrough|demonstrat\w*|deep dive|comment|pourquoi|interessant|interessante|fonctionne|explique\w*|demonstr\w*)\b/.test(query);
  if (projects.length === 1 && substantive) {
    const [projectId] = projects[0];
    if (/\b(walkthrough|walk me through|step by step|end to end|etape par etape|de bout en bout)\b/.test(query)) {
      return resolved('presentation', 'presentProject', { projectId });
    }
    const targetId = `project-overview:${projectId}:challenges`;
    if (visible(targetId)) return resolved('emphasis', 'highlightElement', { targetId, style: 'glow' });
    if (context.projectId === projectId) return { mode: 'conversation' };
    return resolved('navigation', 'openProject', { projectId });
  }
  if (/\b(experience|background|parcours)\b/.test(query) && /\b(sales|vente|ventes)\b/.test(query)) {
    if (visible('journey-chapter:sales')) return resolved('emphasis', 'highlightElement', { targetId: 'journey-chapter:sales', style: 'glow' });
    return resolved('navigation', 'openJourneyChapter', { chapterId: 'sales' });
  }
  return { mode: 'conversation' };
}
