// Nupa describes the author in the third person, even in a local text tour.
const summaries = {
  intro: ['Nour is based in Ottawa and studies political science and economics while working across sales, business systems and applied AI.',
    'Nour est établi à Ottawa. Il étudie les sciences politiques et l’économie et travaille en vente, en systèmes d’affaires et en IA appliquée.'],
  thinking: ['Nour examines incentives and second-order effects, and adjusts his judgment when the evidence changes.',
    'Nour examine les incitatifs et les effets indirects. Il révise son jugement lorsque les faits le justifient.'],
  work: ['Nour starts with the desired outcome and constraints, then uses customer conversations, data and small tests to find what works.',
    'Nour part du résultat recherché et des contraintes. Il s’appuie sur les échanges avec les clients, les données et de petits essais.'],
  direction: ['Nour is interested in consulting and operations roles that combine commercial judgment, strategy and applied AI.',
    'Nour s’intéresse au conseil et à la gestion opérationnelle, à la croisée du jugement commercial, de la stratégie et de l’IA appliquée.'],
  selected: ['Nour’s five selected projects cover customer acquisition, service operations and practical applications of AI.',
    'Les cinq projets choisis de Nour portent sur l’acquisition de clients, les opérations de service et des applications concrètes de l’IA.'],
  entry: ['At H&M, Nour learned to understand customer needs and work under pressure.',
    'Chez H&M, Nour a appris à comprendre les besoins des clients et à travailler sous pression.'],
  sales: ['Nour coached more than ten sales associates and developed training materials. Team sales improved by 15% over that period.',
    'Nour a accompagné plus de dix collègues en vente et préparé du matériel de formation. Les ventes de l’équipe ont progressé de 15 % pendant cette période.'],
  commercial: ['At MPN Capital Markets, Nour generated the highest number of qualified leads in a two-week period. At Browns, he made over $400,000 in individual sales.',
    'Chez MPN Capital Markets, Nour a obtenu le plus grand nombre de prospects qualifiés sur une période de deux semaines. Chez Browns, il a réalisé plus de 400 000 $ en ventes individuelles.'],
  education: ['Nour studies political science and economics at the University of Ottawa, examining institutions and incentives alongside commercial decisions.',
    'Nour étudie les sciences politiques et l’économie à l’Université d’Ottawa. Il s’intéresse aux institutions et aux incitatifs derrière les décisions commerciales.'],
  technology: ['Nour has worked on AI agents and automation at H2Ops, on Safiy-Agent and in independent projects. He evaluates technology by operational fit, adoption and privacy.',
    'Nour a travaillé sur des agents d’IA et des automatisations chez H2Ops, sur Safiy-Agent et dans des projets indépendants. Il évalue leur utilité opérationnelle, leur adoption et la protection des données.'],
  acquisition: ['Nour connected commercial strategy and demo engagement with the next sales action.',
    'Nour a relié la stratégie commerciale et l’intérêt pour les démonstrations aux prochaines actions de vente.'],
  h2ops: ['Nour worked on the Dispatch intake, from how a request enters the system to how the customer receives a reference.',
    'Nour a travaillé sur la réception des demandes dans Dispatch, de leur entrée dans le système à l’envoi d’une référence au client.'],
  communications: ['Nour led the customer communications project from planning through implementation, testing and release preparation.',
    'Nour a dirigé le projet de communications clients, de la planification jusqu’à la préparation du lancement.'],
  knowledge: ['Nour worked on the knowledge structure, onboarding, chat, playbooks and organizational memory.',
    'Nour a travaillé sur la structure des connaissances, l’accueil des utilisateurs, le clavardage, les guides et la mémoire organisationnelle.'],
  safiy: ['Nour worked on the knowledge and release layers of Safiy-Agent, building on the open-source Meeting Transcriber project.',
    'Nour a travaillé sur les connaissances et la préparation du lancement de Safiy-Agent, en s’appuyant sur le projet libre Meeting Transcriber.'],
  contact: ['Nour is open to career opportunities, consulting engagements and conversations across business, sales and technology. LinkedIn is the best channel for roles and consulting; the résumé is available from Contact.',
    'Nour est ouvert aux occasions de carrière, aux mandats de conseil et aux échanges en affaires, en vente et en technologie. LinkedIn est le meilleur canal pour les rôles et le conseil; le CV est disponible dans la section Contact.']
};

export function presentationSummary(key, locale) {
  return summaries[key]?.[locale === 'fr' ? 1 : 0];
}

export function presentationOpening(locale) {
  return locale === 'fr'
    ? 'Bienvenue dans cette présentation interactive du portfolio de Nour. Vous pouvez prendre des notes, poser une question à tout moment, sélectionner un passage ou ouvrir une page qui vous intéresse. Nupa peut vous expliquer ce que vous regardez et adapter la visite à vos questions.'
    : 'Welcome to this interactive tour of Nour’s portfolio. Feel free to take notes, ask a question anytime, highlight a passage, or open a page you’d like to explore. Nupa can explain what you’re looking at and adapt the tour to your questions.';
}

export function presentationAudience(message) {
  const text = String(message || '').toLowerCase();
  if (/\b(?:hir(?:e|ing)|head of hr|human resources|recruit\w*|candidate|job opening|interview|embauch\w*|recrut\w*|candidat\w*|ressources humaines)\b/.test(text)) return 'hiring';
  if (/\b(?:our (?:business|company|customers|operations|team)|my business|client project|business owner|looking to automate|notre (?:entreprise|équipe|activité)|nos clients|mon entreprise|mandat)\b/.test(text)) return 'business';
  return null;
}

export function presentationCheckIn(index, total, locale, audience) {
  if (index === 0 || index >= total - 1 || (index !== 1 && index % 4 !== 0)) return '';
  if (index === 1 && audience === 'hiring') return locale === 'fr'
    ? 'Quelle qualité compte le plus pour vous dans le poste que vous cherchez à pourvoir?'
    : 'What matters most to you in the person you hire for this role?';
  if (index === 1 && audience === 'business') return locale === 'fr'
    ? 'Quel problème aimeriez-vous résoudre en priorité dans votre entreprise?'
    : 'What’s the biggest problem you’d want to solve in your business right now?';
  return index === 1
    ? (locale === 'fr' ? 'Qu’est-ce qui vous serait le plus utile à explorer : la vente, les opérations ou le travail en IA de Nour?'
      : 'What would you most like to explore: sales, operations, or Nour’s AI work?')
    : (locale === 'fr' ? 'Qu’est-ce qui vous intéresse le plus jusqu’ici?' : 'What stands out to you so far?');
}

export function presentationNextSteps(locale, interested) {
  if (interested) return locale === 'fr'
    ? 'Si vous souhaitez en parler avec Nour, Nupa peut ouvrir le formulaire pour demander un court appel ou préparer un message à lui transmettre. Quelle option vous conviendrait?'
    : 'If you’d like to talk this through with Nour, Nupa can open the form to request a quick call or help you draft a message to him. Would either be useful?';
  return locale === 'fr'
    ? 'Est-ce que le travail de Nour correspond à ce que vous cherchez? Vous pouvez aussi choisir une page ou poser une autre question.'
    : 'Does any of Nour’s work sound like a fit for what you’re looking for? You can also pick a page to explore or ask another question.';
}

export function presentationContactChoice(message) {
  const text = String(message || '').trim().toLowerCase().replace(/[.!?]+$/, '');
  if (/^(?:a (?:quick )?call|a meeting|(?:book|schedule) (?:a )?(?:quick )?call|un (?:court )?appel|une rencontre|un rendez-vous)(?:,? (?:please|s’il vous plaît|svp))?$/.test(text)) return 'booking';
  if (/^(?:an inquiry|a message|send (?:him )?a message|un message|une demande|envoyez-lui un message)(?:,? (?:please|s’il vous plaît|svp))?$/.test(text)) return 'inquiry';
  return null;
}
