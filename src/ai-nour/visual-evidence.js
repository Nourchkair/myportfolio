const plain = (value) => String(value || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
const topics = [
  ['acquisition', /\b(customer acquisition|acquisition (?:de|des|client)|prospection)\b/],
  ['h2ops', /\bdispatch\b/],
  ['communications', /\b(customer communications|communications? (?:avec les clients|clients?|ia)|ai (?:voice|sms) agent)\b/],
  ['knowledge', /\b(?:b\.?r\.?a\.?i\.?n|organizational knowledge|connaissances organisationnelles)\b/],
  ['safiy', /\bsafiy(?:-agent)?\b/]
];

export const VISUAL_INITIATIVE = 'Show portfolio evidence when it improves a substantive explanation, even without a command: a sales experience question can benefit from the relevant Journey chapter; a workflow question from one relevant project or step. Prefer one visible emphasis, then one relevant navigation if necessary. Simple facts and greetings stay conversational. A detailed walkthrough can start a presentation; a specific node should not. No movement if the visitor asks to stay on this page or reports browsing independently. Never translate visual initiative into external actions.';

export function planPortfolioEvidence(message, context, validate) {
  const query = plain(message);
  if (/\b(don.t (?:show|navigate|move|open)|no (?:visuals|navigation)|without (?:showing|navigating)|stay here|browse (?:alone|independently)|ne (?:montrez|changez|quittez|naviguez) pas|sans (?:naviguer|ouvrir)|reste[rz] ici)\b/.test(query)) return { mode: 'conversation', noEffects: true };
  const visible = (id) => context.targets?.some((target) => target.id === id && target.visible === true);
  const resolved = (mode, name, args) => {
    const result = validate(name, args);
    return result.ok ? { mode, actions: result.actions || [result.action] } : { mode: 'conversation' };
  };
  const section = (id) => context.route === ({ me: '/me', brain: '/me/brain', projects: '/projects', journey: '/journey', contact: '/contact' })[id]
    ? { mode: 'conversation' } : resolved('navigation', 'openSection', { section: id });
  if (/\b(walk me through (?:(?:the|your) )?(?:whole )?portfolio|give me (?:a )?(?:portfolio )?tour|show me around(?: your)? portfolio|tour of (?:the )?portfolio|tell me the story of your career|fais(?:-moi)? visiter|presentez-moi votre parcours|raconte(?:z)?(?:-moi)? votre parcours|tour d.horizon)\b/.test(query)) {
    const scope = /\b(journey|career|parcours|carriere)\b/.test(query) ? 'journey'
      : /\b(brain|thinking|mindset|reflexion|approche)\b/.test(query) ? 'brain'
        : /\b(projects?|projets?|work|travaux)\b/.test(query) ? 'projects' : 'all';
    return resolved('presentation', 'presentPortfolio', { scope });
  }
  if (context.projectId && context.projectView === 'overview' && !context.interaction?.selection &&
      /\b(how (?:does|did) (?:this|that|the) project work|show (?:me )?(?:this|the) workflow|comment fonctionne ce projet|montrez(?:-moi)? le flux)\b/.test(query)) {
    return resolved('navigation', 'openProjectFlow', { projectId: context.projectId });
  }
  if (/\b(this|that|ceci|cela|ca|cet element|cette etape)\b/.test(query) && /\b(how|what|explain|quoi|comment|expliquez|fonctionne)\b/.test(query)) {
    const reference = context.interaction?.selection || context.interaction?.click || context.interaction?.focus;
    const targetId = reference?.targetId || (context.projectId && context.nodeId ? `flow-node:${context.projectId}:${context.nodeId}` : null);
    if (targetId && visible(targetId)) return resolved('emphasis', 'pointToElement', { targetId });
  }
  const projects = topics.filter(([, alias]) => alias.test(query));
  const substantive = /\b(how|why|interesting|works?|explain|walkthrough|walk me through|show|tell me about|what is|what (?:did|has)|deep dive|comment|pourquoi|interessant|interessante|fonctionne|explique\w*|demonstr\w*|parle\w*(?:-moi)? de)\b/.test(query);
  if (projects.length === 1 && substantive) {
    const [projectId] = projects[0];
    if (/\b(walkthrough|walk me through|step by step|end to end|etape par etape|de bout en bout)\b/.test(query)) {
      return resolved('presentation', 'presentProject', { projectId });
    }
    if (/\b(how (?:does|did)|workflow|comment|fonctionne)\b/.test(query) && !/\b(contribution|contributed|apport|role)\b/.test(query)) {
      if (context.projectId === projectId && context.projectView === 'flow') return { mode: 'conversation' };
      return resolved('navigation', 'openProjectFlow', { projectId });
    }
    const asksContribution = /\b(contribution|contributed|apport|role|what (?:did|has) (?:he|nour) (?:do|done)|qu.a (?:fait|realise))\b/.test(query);
    const targetId = asksContribution ? `project-contribution:${projectId}` : `project-overview:${projectId}:challenges`;
    if (visible(targetId)) return resolved('emphasis', 'highlightElement', { targetId, style: 'glow' });
    if (context.projectId === projectId) return { mode: 'conversation' };
    return resolved('navigation', 'openProject', { projectId });
  }
  if (projects.length === 2 && /\b(connect\w*|compar\w*|liens?|lies?|relies?|differences?)\b/.test(query)) {
    const targetIds = projects.map(([id]) => `project-card:${id}`);
    if (targetIds.every(visible)) return resolved('emphasis', 'compareElements', { targetIds });
  }
  if (/\b(experience|background|parcours|accomplish\w*|leadership|achievements?|good|bon|resultats?|reussites?)\b/.test(query) && /\b(sales|vente|ventes|commercial\w*)\b/.test(query)) {
    if (visible('journey-chapter:sales')) return resolved('emphasis', 'highlightElement', { targetId: 'journey-chapter:sales', style: 'glow' });
    return resolved('navigation', 'openJourneyChapter', { chapterId: 'sales' });
  }
  if (/\b(contribution|contributed|apport|role)\b/.test(query) && context.projectId) {
    const targetId = `project-contribution:${context.projectId}`;
    if (visible(targetId)) return resolved('emphasis', 'highlightElement', { targetId, style: 'glow' });
  }
  if (/\b(project|projet)\b/.test(query) && /\b(technical|technique|architecture)\b/.test(query) &&
      /\b(which|best|quel|meilleur)\b/.test(query)) {
    const targetId = 'project-card:knowledge';
    if (visible(targetId)) return resolved('emphasis', 'pointToElement', { targetId });
    if (!context.projectId) return resolved('navigation', 'openProject', { projectId: 'knowledge' });
  }
  if (/\b(consultant|consulting|conseil|businesses|entreprises)\b/.test(query) && /\b(how|why|what|comment|pourquoi|quel\w*)\b/.test(query)) {
    if (visible('section:me')) return resolved('emphasis', 'pointToElement', { targetId: 'section:me' });
    if (!context.projectId) return resolved('navigation', 'openSection', { section: 'me' });
  }
  if (/\b(contact(?: him| nour)?|coordonnees|joindre|reach (?:him|nour))\b/.test(query) &&
      /\b(how|where|open|show|comment|ou|ouvre\w*|montre\w*)\b/.test(query)) return section('contact');
  if (/\b(approach business problems|how (?:does|do) (?:he|nour) think|approche des problemes|maniere de (?:reflechir|travailler))\b/.test(query)) return section('brain');
  if (!projects.length && /\b(projects|projets|selected work)\b/.test(query) &&
      /\b(show|open|worked on|built|what|which|montre\w*|ouvre\w*|quel\w*|realise\w*)\b/.test(query)) return section('projects');
  if (/\b(professional background|career (?:history|experience)|leadership experience|work experience|parcours professionnel|experience professionnelle|why should i hire)\b/.test(query)) return section('journey');
  if (/\b(tell me about nour|who is nour|what should i know about (?:him|nour)|qui est nour|presente\w*(?:-moi)? nour|parle\w*(?:-moi)? de nour)\b/.test(query)) return section('me');
  return { mode: 'conversation' };
}
