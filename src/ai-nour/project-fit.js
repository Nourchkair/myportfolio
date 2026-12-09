// Map visitor language to capabilities, independently of the projects that
// demonstrate them. Stronger project traits break ties on broad requests.
const interests = {
  automation: /\b(?:automati\w*|streamlin\w*|ai (?:work|workflows?)|manual (?:work|tasks?|steps?|data entry)|repetitive tasks?|travail en ia|travail manuel|taches repetitives)\b/,
  consulting: /\b(?:consult\w*|conseil|advisory|commercial strategy|strategie commerciale|business transformation|transformation numerique)\b/,
  internal: /\b(?:internal|in[- ]house|back[- ]office|employee\w*|team productivity|interne\w*|employe\w*|productivite des equipes)\b/,
  operations: /\b(?:operations?|operational|coordination|process improvement|amelioration des processus)\b/,
  workflow: /\b(?:workflows?|integrations?|process(?:es)?|flux(?: de travail)?|processus|integration\w*)\b/,
  fieldService: /\b(?:contractors?|sous[- ]traitants?|field service|service requests?|work orders?|operations? de service|contractor dispatch)\b/,
  growth: /\b(?:sales|prospection|outreach|pipeline|lead generation|client discovery|decouverte client|ventes?|prospects?)\b/,
  customer: /\b(?:customer support|customer experience|customer communications|client service|customer inquiries|communications? clients?|soutien client|service a la clientele|demandes des clients)\b/,
  scheduling: /\b(?:scheduling|appointments?|booking|rendez-vous|prise de rendez-vous|planification)\b/,
  conversational: /\b(?:voice agents?|voice ai|conversational ai|chatbots?|sms|reactivation|agents? vocaux?|ia conversationnelle)\b/,
  knowledge: /\b(?:knowledge base|knowledge management|organizational knowledge|onboarding|playbooks?|internal documents?|connaissances|formation interne|accueil des employes|procedures internes)\b/,
  workplace: /\b(?:meeting notes|meeting transcri\w*|transcription|workplace assistant|personal productivity|notes de reunion|assistant de travail)\b/,
  privacy: /\b(?:privacy|local[- ]first|confidentialite|donnees locales)\b/
};

const projectProfiles = [
  { id: 'acquisition', name: /\b(?:customer acquisition|acquisition (?:de|des) clients?)\b/,
    traits: { growth: 8, automation: 4, consulting: 4, workflow: 2, customer: 2 } },
  { id: 'h2ops', name: /\b(?:dispatch|service dispatch)\b/,
    traits: { fieldService: 9, operations: 7, automation: 3, consulting: 4, internal: 2, workflow: 4, scheduling: 3 } },
  { id: 'communications', name: /\b(?:ai customer communications|communications? ia (?:clients|avec les clients))\b/,
    traits: { customer: 7, scheduling: 7, conversational: 8, automation: 5, consulting: 4, workflow: 3 } },
  { id: 'knowledge', name: /\bb\.r\.a\.i\.n\.?\b/,
    traits: { knowledge: 9, internal: 7, operations: 3, automation: 3, consulting: 5, workflow: 3 } },
  { id: 'safiy', name: /\bsafiy(?:-agent)?\b/,
    traits: { workplace: 9, privacy: 8, internal: 5, knowledge: 3, automation: 3, workflow: 3 } }
];

const broad = new Set(['automation', 'consulting', 'workflow']);

const projectUses = {
  acquisition: ['connect prospect discovery and demo engagement to sales follow-up',
    'relier la recherche de prospects et leur intérêt pour les démonstrations au suivi commercial'],
  h2ops: ['route incoming service requests and track handoffs through dispatch',
    'acheminer les demandes de service et suivre leur prise en charge'],
  communications: ['handle customer conversations, appointment requests and follow-ups',
    'gérer les échanges avec les clients, les demandes de rendez-vous et les suivis'],
  knowledge: ['make shared company knowledge and playbooks usable across a team',
    'rendre les connaissances et les guides de l’entreprise utilisables par toute l’équipe'],
  safiy: ['help individuals capture meeting context and turn it into useful follow-up',
    'aider chacun à conserver le contexte de ses réunions et à en tirer des actions de suivi']
};

export function presentationProjectUse(projectId, locale) {
  return projectUses[projectId]?.[locale === 'fr' ? 1 : 0];
}

export function presentationProjectPreferences(message) {
  const text = String(message || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/’/g, "'");
  const excluded = [];
  const positive = text.replace(/\b(?:not|skip|no need for|don't (?:show|cover)|pas|sauf|evitez)\b.*?(?=\b(?:but|rather|mais|plutot)\b|[,.!?;]|$)/g, (clause) => {
    excluded.push(clause);
    return ' ';
  });
  const candidates = projectProfiles.filter(({ name }) => !excluded.some((clause) => name.test(clause)));
  const named = candidates.filter(({ name }) => name.test(positive)).map(({ id }) => id);
  const excludedProjectIds = projectProfiles.filter(({ name }) => excluded.some((clause) => name.test(clause))).map(({ id }) => id);
  if (named.length) return { projectIds: named, excludedProjectIds };
  const requested = Object.keys(interests).filter((trait) => interests[trait].test(positive));
  const specific = requested.filter((trait) => !broad.has(trait));
  const ranked = candidates.map(({ id, traits }) => ({
    id,
    // A sector, audience or use case should carry more weight than "automation."
    score: requested.reduce((sum, trait) => sum + (traits[trait] || 0) * (broad.has(trait) ? 1 : 2), 0),
    specificFit: specific.reduce((best, trait) => Math.max(best, traits[trait] || 0), 0)
  })).filter(({ score, specificFit }) => score > 0 && (!specific.length || specificFit >= 4))
    .sort((a, b) => b.score - a.score);
  const cutoff = (ranked[0]?.score || 0) * .55;
  return {
    projectIds: ranked.filter(({ score }) => score >= cutoff).slice(0, 3).map(({ id }) => id),
    excludedProjectIds
  };
}

export function rankPresentationProjects(message) {
  return presentationProjectPreferences(message).projectIds;
}
