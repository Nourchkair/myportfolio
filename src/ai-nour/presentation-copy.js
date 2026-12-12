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
  selected: ['Nour’s six selected projects cover customer acquisition, service operations and practical applications of AI, including the portfolio itself.',
    'Les six projets choisis de Nour portent sur l’acquisition de clients, les opérations de service et des applications concrètes de l’IA, y compris le portfolio lui-même.'],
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
  safiy: ['Nour built Safiy-Agent as a local-first meeting assistant that captures conversations, connects knowledge, retrieves context and supports follow-up.',
    'Nour a construit Safiy-Agent comme un assistant de réunion local d’abord qui capture les conversations, relie les connaissances, récupère le contexte et soutient le suivi.'],
  nupa: ['Nour designed and built Nupa, Nour’s Unique Portfolio Assistant, end-to-end: the assistant, its portfolio knowledge and retrieval, the Worker and the first-party contact boundary.',
    'Nour a conçu et construit Nupa, Nour’s Unique Portfolio Assistant, de bout en bout : l’assistant, ses connaissances et sa récupération d’informations sur le portfolio, le Worker et la frontière de contact first-party.'],
  contact: ['Nour is open to career opportunities, consulting engagements and conversations across business, sales and technology. LinkedIn is the best channel for roles and consulting; the résumé is available from Contact.',
    'Nour est ouvert aux occasions de carrière, aux mandats de conseil et aux échanges en affaires, en vente et en technologie. LinkedIn est le meilleur canal pour les rôles et le conseil; le CV est disponible dans la section Contact.']
};

export function presentationSummary(key, locale) {
  return summaries[key]?.[locale === 'fr' ? 1 : 0];
}

export function presentationOpening(locale) {
  return locale === 'fr'
    ? 'Bienvenue dans cette visite interactive du portfolio de Nour. Vous pouvez prendre des notes, poser une question à tout moment, sélectionner un passage ou ouvrir une page qui vous intéresse. Je peux vous expliquer ce que vous regardez et adapter la visite à vos questions. Dites-moi à tout moment de mettre l’accent sur un rôle, un projet ou une compétence.'
    : 'Welcome to this interactive tour of Nour’s portfolio. Feel free to take notes, ask a question anytime, highlight a passage, or open a page you’d like to explore. I can explain what you’re looking at and adapt the tour to your questions. Tell me anytime to focus on a role, project, or skill.';
}

export function presentationBriefing(locale, duration = '') {
  const fr = locale === 'fr';
  const durationText = duration ? (fr ? ` Cela prend généralement ${duration}.` : ` It usually takes ${duration}.`) : '';
  return fr
    ? `C’est une visite interactive du portfolio de Nour. Je vais couvrir son parcours, son cheminement, des projets choisis et comment le joindre. Vous pouvez m’interrompre, poser une question, ouvrir une page ou mettre la visite en pause à tout moment.${durationText}`
    : `This is an interactive tour of Nour’s portfolio. I’ll cover his background, the journey, selected projects and how to reach him. You can interrupt, ask a question, open a page or pause at any point.${durationText}`;
}

export function presentationReadyQuestion(locale) {
  return locale === 'fr' ? 'On commence?' : 'Ready to start?';
}

export function presentationReadyReplies(locale) {
  return locale === 'fr'
    ? ['Commencer la visite', 'Poser une question', 'Pas maintenant']
    : ['Start the tour', 'Ask a question', 'Not now'];
}

export function presentationDeferred(locale) {
  return locale === 'fr'
    ? 'Pas de problème — quand vous voulez, dites-le-moi et je lancerai la visite.'
    : 'No worries — whenever you’re ready, just tell me and I’ll start the tour.';
}

export function presentationAudience(message) {
  const text = String(message || '').toLowerCase();
  if (/\b(?:hir(?:e|ing)|head of hr|human resources|recruit\w*|candidate|job opening|interview|embauch\w*|recrut\w*|candidat\w*|ressources humaines)\b/.test(text)) return 'hiring';
  if (/\b(?:our (?:business|company|customers|operations|team)|my business|client project|business owner|looking to automate|notre (?:entreprise|équipe|activité)|nos clients|mon entreprise|mandat)\b/.test(text)) return 'business';
  return null;
}

// Check-ins happen at section boundaries. Each question asks about the
// visitor's own context, what was just shown, or the depth they need — never
// about portfolio sections they have not seen yet.
export function presentationCheckIn(stage, locale, audience, focusKey = 'balanced') {
  const fr = locale === 'fr';
  const key = focusKey && focusKey !== 'balanced'
    ? focusKey
    : audience === 'hiring' ? 'hiring' : audience === 'business' ? 'consulting' : 'balanced';
  if (stage === 'focus') {
    if (key === 'hiring') return {
      text: fr
        ? 'De quoi cette personne sera-t-elle responsable au cours des premiers mois?'
        : 'What will this person own in the first few months?',
      replies: fr ? ['Revenus', 'Opérations', 'Systèmes et IA', 'Je ne sais pas encore']
        : ['Revenue', 'Operations', 'Systems and AI', 'Not sure yet']
    };
    if (key === 'consulting') return {
      text: fr
        ? 'Qu’aimeriez-vous corriger en premier?'
        : 'What would you most like to fix first?',
      replies: fr ? ['Croissance des ventes', 'Opérations de service', 'Connaissances internes', 'Je ne sais pas encore']
        : ['Sales growth', 'Service operations', 'Internal knowledge', 'Not sure yet']
    };
    if (key === 'ai') return {
      text: fr
        ? 'Qu’est-ce qu’un système d’IA utile changerait pour votre équipe?'
        : 'What would a useful AI system change for your team?',
      replies: fr ? ['La réponse aux clients', 'Les connaissances internes', 'Le travail manuel', 'Je ne sais pas encore']
        : ['Customer response', 'Internal knowledge', 'Manual work', 'Not sure yet']
    };
    if (key === 'projects') return {
      text: fr
        ? 'Évaluez-vous la façon dont le travail a été livré, ce qu’il a produit, ou les deux?'
        : 'Are you evaluating how the work was delivered, what it achieved, or both?',
      replies: fr ? ['La livraison', 'Les résultats', 'Les deux']
        : ['Delivery', 'Outcomes', 'Both']
    };
    if (key === 'sales') return {
      text: fr
        ? 'Qu’est-ce que le poste ou le projet devrait améliorer en premier?'
        : 'What would the role or project need to improve first?',
      replies: fr ? ['Les revenus', 'La performance de l’équipe', 'Le processus', 'Je ne sais pas encore']
        : ['Revenue', 'Team performance', 'Process', 'Not sure yet']
    };
    return {
      text: fr
        ? 'Pour vous montrer les bonnes choses — qu’est-ce qui vous amène : un poste à pourvoir, un problème client, ou une curiosité générale?'
        : 'So I show the right things — what brings you here: a role you’re hiring for, a client problem, or general interest?',
      replies: fr ? ['Un poste à pourvoir', 'Un problème client', 'Une curiosité générale']
        : ['A role', 'A client problem', 'Just exploring']
    };
  }
  if (stage === 'profile') return {
    text: fr
      ? 'Ce parcours est-il clair, ou voulez-vous que je précise un point?'
      : 'Does that background make sense, or should I clarify one part?',
    replies: fr ? ['C’est clair', 'Préciser un point', 'Continuer']
      : ['It’s clear', 'Clarify one part', 'Keep going']
  };
  if (stage === 'background') return {
    text: fr
      ? 'C’est le parcours. Dois-je approfondir la façon dont Nour réfléchit et travaille, ou passer aux preuves de projet?'
      : 'That’s the background. Should I go deeper on how Nour thinks and works, or move to the project evidence?',
    replies: fr ? ['Approfondir', 'Passer aux projets', 'Garder ce rythme']
      : ['Go deeper', 'Project evidence', 'Keep this pace']
  };
  if (stage === 'selected') return {
    text: fr
      ? 'Ces projets se tiennent-ils ensemble, ou dois-je expliquer pourquoi ceux-là?'
      : 'Do these projects make sense together, or should I explain why these?',
    replies: fr ? ['Ils se tiennent', 'Expliquer la sélection', 'Continuer']
      : ['They make sense', 'Explain the selection', 'Keep going']
  };
  if (stage === 'depth') return {
    text: fr
      ? 'Pour ce projet, voir comment il a été construit vous aiderait-il, ou le résultat d’affaires suffit-il?'
      : 'For this project, would seeing how it was built help, or is the business outcome enough?',
    replies: fr ? ['Comment il a été construit', 'Le résultat suffit', 'Garder ce rythme']
      : ['How it was built', 'The outcome is enough', 'Keep this pace']
  };
  if (stage === 'clarity') return {
    text: fr
      ? 'Ce flux était-il clair, ou dois-je le reprendre plus lentement?'
      : 'Was that workflow clear, or should I walk through it more slowly?',
    replies: fr ? ['C’est clair', 'Reprendre le flux', 'Simplifier']
      : ['It’s clear', 'Walk it again', 'Simplify it']
  };
  if (stage === 'pace') return {
    text: fr
      ? 'Nous approchons de la fin. Le niveau de détail vous convient-il, ou devrais-je accélérer vers le contact?'
      : 'We’re near the end. Is the level of detail right, or should I move faster to Contact?',
    replies: fr ? ['Plus de détail', 'Accélérer', 'Garder ce rythme']
      : ['More detail', 'Move faster', 'Keep this pace']
  };
  return null;
}

// Two opening questions collect the visitor's context before the full tour.
// They are asked even when an emphasis was selected; the emphasis only changes
// the question wording and the initial ordering.
export function presentationIntakeQuestion(stage, locale, audience, focusKey = 'balanced') {
  if (stage === 0) return presentationCheckIn('focus', locale, audience, focusKey);
  if (stage !== 1) return null;
  const fr = locale === 'fr';
  const key = focusKey && focusKey !== 'balanced'
    ? focusKey
    : audience === 'hiring' ? 'hiring' : audience === 'business' ? 'consulting' : 'balanced';
  if (key === 'hiring') return {
    text: fr ? 'À quoi ressemblerait une réussite dans les six premiers mois?' : 'What would success look like in the first six months?',
    replies: fr ? ['Croissance des revenus', 'Meilleures opérations', 'Systèmes plus solides', 'Je ne sais pas encore']
      : ['Revenue growth', 'Better operations', 'Stronger systems', 'Not sure yet']
  };
  if (key === 'consulting') return {
    text: fr ? 'À quoi ressemblerait un bon résultat pour vous?' : 'What would a good outcome look like for you?',
    replies: fr ? ['Plus de revenus', 'Moins de travail manuel', 'Décisions plus claires', 'Je ne sais pas encore']
      : ['More revenue', 'Less manual work', 'Clearer decisions', 'Not sure yet']
  };
  if (key === 'ai') return {
    text: fr ? 'Quelle est la contrainte principale aujourd’hui : les données, l’adoption ou le processus?' : 'What is the biggest constraint today: data, adoption, or the process itself?',
    replies: fr ? ['Les données', 'L’adoption', 'Le processus', 'Je ne sais pas encore']
      : ['Data', 'Adoption', 'The process', 'Not sure yet']
  };
  if (key === 'projects') return {
    text: fr ? 'Qu’est-ce qui vous aiderait le plus : les décisions derrière le travail, ou le flux lui-même?' : 'Which would help more: the decisions behind the work, or the workflow itself?',
    replies: fr ? ['Les décisions', 'Le flux', 'Les deux']
      : ['Decisions', 'Workflow', 'Both']
  };
  if (key === 'sales') return {
    text: fr ? 'Qu’est-ce que « bien » veut dire : plus de revenus, une meilleure équipe ou un meilleur processus?' : 'What does good look like: more revenue, a stronger team, or a better process?',
    replies: fr ? ['Revenus', 'Équipe', 'Processus', 'Un mélange']
      : ['Revenue', 'Team', 'Process', 'A mix']
  };
  return {
    text: fr ? 'Qu’est-ce qui rendrait cette visite vraiment utile : les résultats, la façon dont Nour travaille, ou les décisions derrière les projets?' : 'What would make this most useful: the results, how Nour works, or the decisions behind the projects?',
    replies: fr ? ['Les résultats', 'Sa façon de travailler', 'Les décisions', 'Un peu de chaque']
      : ['Results', 'How he works', 'Project decisions', 'A bit of each']
  };
}


export function presentationHandover(locale, pending = []) {
  const fr = locale === 'fr';
  const list = pending.filter(Boolean).slice(0, 3);
  const skipped = list.length
    ? (fr
      ? `Nous n’avons pas couvert ${list.join(', ')}. Vous pouvez y revenir plus tard. `
      : `We didn’t cover ${list.join(', ')}. You can come back to them later. `)
    : '';
  return skipped + (fr
    ? 'Pour la suite, je peux ouvrir le calendrier de Nour pour un court appel, ou le formulaire pour lui laisser un message. Que préférez-vous?'
    : 'For the next step, I can open Nour’s calendar for a short call, or the form to leave him a message. Which would you prefer?');
}

export function presentationHandoverReplies(locale) {
  return locale === 'fr'
    ? ['Couvrir les parties manquantes', 'Réserver un appel', 'Laisser un message', 'Pas maintenant']
    : ['Cover skipped parts', 'Book a call', 'Leave a message', 'Not now'];
}

export function presentationHandoverDeferred(locale) {
  return locale === 'fr'
    ? 'Pas de problème. Je laisse Contact ici si vous voulez y revenir plus tard.'
    : 'No problem. I’ll leave Contact here if you want to come back to it later.';
}

export function presentationNextSteps(locale, interested) {
  if (interested) return locale === 'fr'
    ? 'Si vous souhaitez en parler avec Nour, je peux ouvrir le formulaire pour demander un court appel ou préparer un message à lui transmettre. Quelle option vous conviendrait?'
    : 'If you’d like to talk this through with Nour, I can open the form to request a quick call or help you draft a message to him. Would either be useful?';
  return locale === 'fr'
    ? 'Est-ce que le travail de Nour correspond à ce que vous cherchez? Vous pouvez aussi choisir une page ou poser une autre question.'
    : 'Does any of Nour’s work sound like a fit for what you’re looking for? You can also pick a page to explore or ask another question.';
}

export function presentationContactChoice(message) {
  const text = String(message || '').trim().toLowerCase().replace(/[.!?]+$/, '');
  if (/^(?:a (?:quick|short|brief) call|a meeting|(?:book|schedule) (?:a )?(?:quick|short|brief) call|un (?:court )?appel|une rencontre|un rendez-vous)(?:,? (?:please|s’il vous plaît|svp))?$/.test(text)) return 'booking';
  if (/^(?:an inquiry|a message|send (?:him )?a message|un message|une demande|envoyez-lui un message)(?:,? (?:please|s’il vous plaît|svp))?$/.test(text)) return 'inquiry';
  return null;
}
