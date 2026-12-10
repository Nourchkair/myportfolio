const STORAGE_KEY = 'nour-os-locale';
const SESSION_LOCALE_KEY = 'nour-os-session-locale';
const RESUME_KEY = 'nour-os-resume-after-locale-change';
const RESUME_HASH_KEY = 'nour-os-locale-change-hash';

try {
  if (sessionStorage.getItem(RESUME_KEY) === 'true') {
    const savedHash = sessionStorage.getItem(RESUME_HASH_KEY);
    sessionStorage.removeItem(RESUME_HASH_KEY);
    if (savedHash?.startsWith('#/') && location.hash !== savedHash) {
      history.replaceState(null, '', savedHash);
    }
  }
} catch {}

const COPY = {
  en: {
    'skip.content': 'Skip to content',
    'nav.primary': 'Primary navigation',
    'nav.portfolio': 'Portfolio navigation',
    'nav.home': 'Home',
    'nav.about': 'About',
    'nav.quickView': 'Professional Quick View',
    'nav.quickViewShort': 'Quick View',
    'quickView.back': "Return to Nour's portfolio",
    'quickView.close': 'Back to portfolio',
    'nav.presentation': 'Presentation',
    'nav.projects': 'Projects',
    'nav.contact': 'Contact',
    'nav.localTime': 'Local time',
    'nav.localEnvironment': 'Local time and environment',
    'nav.scene': 'Alpine Dawn',
    'nav.portfolioCards': "Nour's portfolio cards",
    'nav.portfolioCardGroup': 'Portfolio cards',
    'nav.previousPanel': 'Previous panel',
    'nav.nextPanel': 'Next panel',
    'nav.legal': 'Legal',
    'nav.privacy': 'Privacy',
    'nav.terms': 'Terms',
    'nav.aboutShortcut': 'About (Alt+1)',
    'nav.projectsShortcut': 'Projects (Alt+2)',
    'nav.contactShortcut': 'Contact (Alt+3)',
    'contact.panel': 'Contact Nour',
    'contact.kicker': 'Contact / Career & consulting',
    'contact.close': 'Close contact',
    'contact.headingLead': "Let's talk about ",
    'contact.headingEm': "what's next.",
    'contact.intro': "I'm open to career opportunities, consulting engagements and conversations across business, sales and technology. If you're working on a commercial problem that needs both strategic and technical judgment, I'd like to hear about it.",
    'contact.linkedin': 'Message on LinkedIn',
    'contact.github': 'GitHub',
    'contact.resume': 'Download résumé',
    'contact.book': 'Let’s Chat',
    'contact.message': 'Tell me what you’re working on',
    'contact.workflowClose': 'Close this form',
    'contact.privacy': 'Privacy Policy',
    'contact.terms': 'Terms of Use',
    'page.title': 'Nour Chkair — Business Strategy, Sales & Applied AI',
    'page.description': 'Nour Chkair works where business strategy, sales and applied AI meet. Explore his experience, thinking and selected work.',
    'project.workspace': 'Project workspace',
    'project.backAll': 'Back to all projects',
    'project.all': 'All projects',
    'project.navigation': 'Project navigation',
    'project.previous': 'Previous project',
    'project.next': 'Next project',
    'project.prevShort': 'Prev',
    'project.nextShort': 'Next',
    'project.overview.what': 'What it is',
    'project.overview.challenges': 'Business challenges',
    'project.overview.value': 'Intended business value',
    'project.overview.contribution': 'My Contribution',
    'project.overview.actions': 'Project workflow actions',
    'project.overview.panels': 'Project overview panels',
    'project.process': 'Project process view',
    'project.process.back': 'Back to project',
    'project.process.steps': 'Steps',
    'project.process.map': 'Map',
    'project.process.view': 'Workflow view',
    'project.process.zoom': 'Map zoom controls',
    'project.process.zoomOut': 'Zoom out',
    'project.process.fit': 'Fit whole map',
    'project.process.fitShort': 'Fit',
    'project.process.zoomIn': 'Zoom in',
    'project.process.mapLabel': 'Workflow map',
    'project.process.nodes': 'Workflow nodes',
    'project.process.node': 'Workflow node',
    'project.process.show': 'Show explanation',
    'project.process.hide': 'Hide explanation',
    'project.process.explanation': 'explanation',
    'project.process.connectedFrom': 'Connected from',
    'project.process.connectsTo': 'Connects to',
    'project.process.noLinks': 'No direct connections are defined for this step.',
    'project.process.shared': 'Shared process context',
    'project.process.scope': 'Scope note',
    'project.process.scopeLabel': 'Scope note',
    'project.process.connection': 'Process connection',
    'project.process.branch': 'Branch',
    'project.process.conditional': 'Conditional route',
    'project.process.direct': 'Direct route',
    'project.process.demand': 'Demand path',
    'project.process.supply': 'Supply path',
    'project.process.exception': 'Exception route',
    'project.process.entry': 'Entry',
    'project.process.channel': 'Channel',
    'project.process.outcome': 'Outcome',
    'project.process.knowledge': 'Knowledge',
    'project.process.assistance': 'Assistance',
    'project.process.conceptual': 'Conceptual relationship',
    'project.process.context': 'Context',
    'project.process.assist': 'Assistant action',
    'project.process.feedback': 'Feedback',
    'project.process.connected': 'Connected',
    'project.process.announce': project => `${project} process view`,
    'project.process.step': 'Step',
    'project.process.viewAnnounce': view => `${view} workflow view`,
    'project.previousNamed': project => `Previous project: ${project}`,
    'project.nextNamed': project => `Next project: ${project}`,
    'project.navigationAnnounce': (project, index, total) => `${project}, project ${index} of ${total}`,
    'project.backDeckAnnounce': 'Back to project deck',
    'about.workspace': 'About Nour Chkair',
    'about.back': 'Back to portfolio',
    'about.me': 'About Me',
    'about.greeting': "Hey, I'm Nour!",
    'about.brain': 'My Brain',
    'about.mindset': 'Mindset',
    'about.think': 'How I think.',
    'about.approach': 'Approach',
    'about.work': 'How I work.',
    'about.direction': 'Direction',
    'about.drive': 'What drives me.',
    'about.backIntro': 'Back to introduction',
    'about.journey': 'My Journey',
    'about.journeyDetails': 'My Journey details',
    'about.professional': 'Professional experience',
    'about.chapters': 'My Journey chapters',
    'about.prev': 'Prev',
    'about.next': 'Next',
    'about.prevNoChapter': 'Prev: no previous chapter',
    'about.nextNoChapter': 'Next: no next chapter',
    'about.rolesDates': 'Roles and dates',
    'about.chapterSummary': 'Chapter summary',
    'about.glance': 'At a glance',
    'about.capabilities': 'Core capabilities',
    'about.milestones': 'Milestones',
    'about.focusAreas': 'Focus areas',
    'about.ambitions': 'Long-term ambitions',
    'about.directionNext': 'How it shaped the next step',
    'about.opened': 'About Nour Chkair',
    'card.journey': 'My Journey',
    'card.professional': 'Professional',
    'card.projects': 'Projects',
    'card.selectedWork': 'Selected work',
    'card.exploreJourney': 'Explore my journey',
    'card.exploreAbout': 'Explore About',
    'card.exploreMyJourney': 'Explore My Journey',
    'card.openProjectDeck': 'Open project deck',
    'card.openProject': 'Open project',
    'card.profileIntro': 'I’m Nour Chkair. Here, you’ll get to know a little about me, the experiences that have shaped me, and the way I see things.',
    'card.journeyDesc': 'From customers to commerce to systems.',
    'card.aria': label => `${label} card`,
    'deck.projectsPage': page => `Projects page ${page}`,
    'deck.projectPage': (page, total) => `Project page ${page} of ${total}`,
    'deck.cardPosition': (label, index, total) => `${label}, ${index} of ${total}`,
    'deck.opened': project => `${project}, project deck`,
    'deck.mainPanels': 'Main panels',
    'intro.welcome': 'Welcome to',
    'intro.portfolio': 'Nour’s Portfolio',
    'intro.independent': 'Explore independently',
    'intro.independentDesc': 'Browse the portfolio at your own pace.',
    'intro.withNupa': 'Explore with Nupa',
    'intro.withNupaDesc': 'Ask questions or take a guided tour. AI is optional.',
    'intro.quickView': 'Professional Quick View',
    'intro.quickViewDesc': 'Experience, selected work, résumé and contact in one place.',
    'intro.choose': 'Choose how to begin. Browse independently, open the quick view, or use Nupa.',
    'intro.announce': 'Welcome to Nour’s Portfolio',
    'app.ready': 'Nour OS ready. Use the arrow keys or the card navigation to explore.',
    'app.loading': 'Loading Nour OS.',
    'contact.opened': 'Contact Nour',
    'legal.language': target => `Switch language to ${target === 'fr' ? 'French' : 'English'}`,
    'legal.privacyTitle': 'Privacy Policy — Nour Chkair / Nupa',
    'legal.termsTitle': 'Terms of Use — Nour Chkair / Nupa',
    'legal.privacyDescription': 'Learn how nourchkair.com and Nupa handle visitor information, voice, contact forms and retention.',
    'legal.termsDescription': 'Terms for using nourchkair.com and Nupa, including AI, voice, inquiries, appointments and service limitations.',
    'legal.termsMeta': 'Version 2.1 · Effective December 8, 2026',
    'legal.privacyMeta': 'Version 2.1 · Effective December 8, 2026'
  },
  fr: {
    'skip.content': 'Passer au contenu',
    'nav.primary': 'Navigation principale',
    'nav.portfolio': 'Navigation du portfolio',
    'nav.home': 'Accueil',
    'nav.about': 'À propos',
    'nav.quickView': 'Aperçu professionnel',
    'nav.quickViewShort': 'Aperçu',
    'quickView.back': 'Retour au portfolio de Nour',
    'quickView.close': 'Retour au portfolio',
    'nav.presentation': 'Présentation',
    'nav.projects': 'Projets',
    'nav.contact': 'Contact',
    'nav.localTime': 'Heure locale',
    'nav.localEnvironment': 'Heure locale et environnement',
    'nav.portfolioCards': 'Cartes du portfolio de Nour',
    'nav.portfolioCardGroup': 'Cartes du portfolio',
    'nav.previousPanel': 'Panneau précédent',
    'nav.nextPanel': 'Panneau suivant',
    'nav.scene': 'Aube alpine',
    'nav.legal': 'Mentions légales',
    'nav.privacy': 'Confidentialité',
    'nav.terms': 'Conditions',
    'nav.aboutShortcut': 'À propos (Alt+1)',
    'nav.projectsShortcut': 'Projets (Alt+2)',
    'nav.contactShortcut': 'Contact (Alt+3)',
    'contact.kicker': 'Contact / Carrière et conseil',
    'contact.panel': 'Contacter Nour',
    'contact.close': 'Fermer les coordonnées',
    'contact.headingLead': 'Parlons de ',
    'contact.headingEm': 'la suite.',
    'contact.intro': 'Je suis ouvert aux possibilités de carrière, aux mandats-conseils et aux échanges sur les affaires, la vente et la technologie. Si vous travaillez sur un enjeu commercial qui demande à la fois un regard stratégique et technique, j’aimerais en discuter.',
    'contact.linkedin': 'M’écrire sur LinkedIn',
    'contact.github': 'GitHub',
    'contact.resume': 'Télécharger mon CV',
    'contact.book': 'On se parle',
    'contact.message': 'Parlez-moi de ce que vous préparez',
    'contact.workflowClose': 'Fermer ce formulaire',
    'contact.privacy': 'Politique de confidentialité',
    'contact.terms': 'Conditions d’utilisation',
    'page.title': 'Nour Chkair — Stratégie d’affaires, vente et IA appliquée',
    'page.description': 'Nour Chkair travaille à la croisée de la stratégie d’affaires, de la vente et de l’IA appliquée. Découvrez son parcours, sa réflexion et ses projets.',
    'project.workspace': 'Espace de travail du projet',
    'project.backAll': 'Retour aux projets',
    'project.all': 'Tous les projets',
    'project.navigation': 'Navigation des projets',
    'project.previous': 'Projet précédent',
    'project.next': 'Projet suivant',
    'project.prevShort': 'Préc.',
    'project.nextShort': 'Suiv.',
    'project.overview.what': 'En bref',
    'project.overview.challenges': 'Défis d’affaires',
    'project.overview.value': 'Valeur d’affaires visée',
    'project.overview.contribution': 'Ma contribution',
    'project.overview.actions': 'Actions du processus de projet',
    'project.overview.panels': 'Panneaux d’aperçu du projet',
    'project.process': 'Vue du processus du projet',
    'project.process.back': 'Retour au projet',
    'project.process.steps': 'Étapes',
    'project.process.map': 'Carte',
    'project.process.view': 'Vue du processus',
    'project.process.zoom': 'Commandes de zoom de la carte',
    'project.process.zoomOut': 'Zoom arrière',
    'project.process.fit': 'Ajuster la carte',
    'project.process.fitShort': 'Ajuster',
    'project.process.zoomIn': 'Zoom avant',
    'project.process.mapLabel': 'Carte du processus',
    'project.process.nodes': 'Étapes du processus',
    'project.process.node': 'Étape du processus',
    'project.process.show': 'Afficher l’explication',
    'project.process.hide': 'Masquer l’explication',
    'project.process.explanation': 'explication',
    'project.process.connectedFrom': 'Relié depuis',
    'project.process.connectsTo': 'Relié à',
    'project.process.noLinks': 'Aucun lien direct n’est défini pour cette étape.',
    'project.process.shared': 'Contexte commun du processus',
    'project.process.scope': 'Note sur la portée',
    'project.process.scopeLabel': 'Portée',
    'project.process.connection': 'Lien entre les étapes',
    'project.process.branch': 'Branche',
    'project.process.conditional': 'Parcours conditionnel',
    'project.process.direct': 'Parcours direct',
    'project.process.demand': 'Parcours de la demande',
    'project.process.supply': 'Parcours de l’offre',
    'project.process.exception': 'Parcours d’exception',
    'project.process.entry': 'Entrée',
    'project.process.channel': 'Canal',
    'project.process.outcome': 'Résultat',
    'project.process.knowledge': 'Connaissances',
    'project.process.assistance': 'Assistance',
    'project.process.conceptual': 'Lien conceptuel',
    'project.process.context': 'Contexte',
    'project.process.assist': 'Action de l’assistant',
    'project.process.feedback': 'Rétroaction',
    'project.process.connected': 'Éléments liés',
    'project.process.announce': project => `Processus de ${project}`,
    'project.process.step': 'Étape',
    'project.process.viewAnnounce': view => `Vue du processus : ${view}`,
    'project.previousNamed': project => `Projet précédent : ${project}`,
    'project.nextNamed': project => `Projet suivant : ${project}`,
    'project.navigationAnnounce': (project, index, total) => `${project}, projet ${index} sur ${total}`,
    'project.backDeckAnnounce': 'Retour aux projets',
    'about.workspace': 'À propos de Nour Chkair',
    'about.back': 'Retour au portfolio',
    'about.me': 'À propos de moi',
    'about.greeting': 'Bonjour, je suis Nour!',
    'about.brain': 'Ma réflexion',
    'about.mindset': 'État d’esprit',
    'about.think': 'Ma façon de réfléchir.',
    'about.approach': 'Approche',
    'about.work': 'Ma façon de travailler.',
    'about.direction': 'Orientation',
    'about.drive': 'Ce qui me motive.',
    'about.backIntro': 'Retour à la présentation',
    'about.journey': 'Mon parcours',
    'about.journeyDetails': 'Détails de mon parcours',
    'about.professional': 'Expérience professionnelle',
    'about.chapters': 'Étapes de mon parcours',
    'about.prev': 'Précédent',
    'about.next': 'Suivant',
    'about.prevNoChapter': 'Précédent : aucune étape précédente',
    'about.nextNoChapter': 'Suivant : aucune étape suivante',
    'about.rolesDates': 'Postes et dates',
    'about.chapterSummary': 'Résumé de l’étape',
    'about.glance': 'En bref',
    'about.capabilities': 'Compétences clés',
    'about.milestones': 'Étapes marquantes',
    'about.focusAreas': 'Domaines d’intérêt',
    'about.ambitions': 'Objectifs à long terme',
    'about.directionNext': 'Comment cette étape a orienté la suite',
    'about.opened': 'À propos de Nour Chkair',
    'card.journey': 'Mon parcours',
    'card.professional': 'Professionnel',
    'card.projects': 'Projets',
    'card.selectedWork': 'Projets choisis',
    'card.exploreJourney': 'Découvrir mon parcours',
    'card.exploreAbout': 'Découvrir mon profil',
    'card.exploreMyJourney': 'Découvrir mon parcours',
    'card.openProjectDeck': 'Voir les projets',
    'card.openProject': 'Voir le projet',
    'card.profileIntro': 'Je suis Nour Chkair. Découvrez qui je suis, les expériences qui m’ont façonné et ma façon de voir les choses.',
    'card.journeyDesc': 'Des clients au commerce, puis aux systèmes.',
    'card.aria': label => `Carte : ${label}`,
    'deck.projectsPage': page => `Page de projets ${page}`,
    'deck.projectPage': (page, total) => `Page de projets ${page} sur ${total}`,
    'deck.cardPosition': (label, index, total) => `${label}, ${index} sur ${total}`,
    'deck.opened': (project) => `${project}, projets`,
    'deck.mainPanels': 'Panneaux principaux',
    'intro.welcome': 'Bienvenue chez',
    'intro.portfolio': 'Le portfolio de Nour',
    'intro.independent': 'Explorer par moi-même',
    'intro.independentDesc': 'Parcourez le portfolio à votre rythme.',
    'intro.withNupa': 'Explorer avec Nupa',
    'intro.withNupaDesc': 'Posez des questions ou suivez une visite guidée. L’IA est facultative.',
    'intro.quickView': 'Aperçu professionnel',
    'intro.quickViewDesc': 'Expérience, projets, CV et contact au même endroit.',
    'intro.choose': 'Choisissez comment commencer : explorez, consultez l’aperçu ou utilisez Nupa.',
    'intro.announce': 'Bienvenue dans le portfolio de Nour',
    'app.ready': 'Nour OS est prêt. Utilisez les flèches ou la navigation des cartes pour explorer.',
    'app.loading': 'Chargement de Nour OS.',
    'contact.opened': 'Contacter Nour',
    'legal.language': target => `Passer en ${target === 'fr' ? 'français' : 'anglais'}`,
    'legal.privacyTitle': 'Politique de confidentialité — Nour Chkair / Nupa',
    'legal.termsTitle': 'Conditions d’utilisation — Nour Chkair / Nupa',
    'legal.privacyDescription': 'Découvrez comment nourchkair.com et Nupa traitent les renseignements, la voix, les formulaires de contact et la conservation.',
    'legal.termsDescription': 'Conditions d’utilisation de nourchkair.com et Nupa concernant l’IA, la voix, les demandes, les rendez-vous et les limites du service.',
    'legal.termsMeta': 'Version 2.1 · En vigueur le 8 décembre 2026',
    'legal.privacyMeta': 'Version 2.1 · En vigueur le 8 décembre 2026',
  }
};

export function getSiteLocale() {
  try {
    const selected = sessionStorage.getItem(SESSION_LOCALE_KEY);
    if (selected === 'en' || selected === 'fr') return selected;
  } catch {}
  return 'en';
}

export function setSiteLocale(locale) {
  const selected = locale === 'fr' ? 'fr' : 'en';
  try {
    sessionStorage.setItem(SESSION_LOCALE_KEY, selected);
    localStorage.setItem(STORAGE_KEY, selected);
    localStorage.setItem('ainour:locale', selected);
  } catch {}
  return selected;
}

export function siteText(key, locale = getSiteLocale(), ...args) {
  const value = COPY[locale]?.[key];
  return typeof value === 'function' ? value(...args) : (value ?? key);
}

function applyLocaleToDocument() {
  if (typeof document === 'undefined') return;
  const locale = getSiteLocale();
  const root = document.documentElement;
  root.lang = locale;
  root.dataset.siteLocale = locale;
  document.querySelectorAll('[data-site-language-toggle]').forEach(button => {
    button.textContent = locale === 'fr' ? 'EN' : 'FR';
    const targetLocale = locale === 'fr' ? 'en' : 'fr';
    button.setAttribute('aria-label', `${button.textContent} — ${siteText('legal.language', locale, targetLocale)}`);
    button.setAttribute('title', siteText('legal.language', locale, targetLocale));
    button.setAttribute('aria-pressed', String(locale === 'fr'));
  });
  document.querySelectorAll('[data-site-copy]').forEach(element => {
    const key = element.dataset.siteCopy;
    const value = COPY[locale]?.[key];
    if (typeof value !== 'string') return;
    const attribute = element.dataset.siteCopyAttr;
    if (attribute) element.setAttribute(attribute, value);
    else element.textContent = value;
  });
  document.querySelectorAll('[data-site-title-copy]').forEach(element => {
    const value = siteText(element.dataset.siteTitleCopy, locale);
    if (element.tagName === 'TITLE') element.textContent = value;
    else element.setAttribute('title', value);
  });
  document.querySelectorAll('[data-site-description-copy]').forEach(element => {
    element.setAttribute('content', siteText(element.dataset.siteDescriptionCopy, locale));
  });
  document.querySelectorAll('[data-site-meta-copy]').forEach(element => {
    element.setAttribute('content', siteText(element.dataset.siteMetaCopy, locale));
  });
  if (!document.body?.hasAttribute('data-legal-page')) {
    document.title = siteText('page.title', locale);
  }
  if (document.body?.hasAttribute('data-legal-page')) {
    const terms = location.pathname.includes('/terms');
    document.title = siteText(terms ? 'legal.termsTitle' : 'legal.privacyTitle', locale);
    const meta = document.querySelector('body[data-legal-page] .legal-version');
    if (meta) meta.textContent = siteText(terms ? 'legal.termsMeta' : 'legal.privacyMeta', locale);
  }
}

if (typeof document !== 'undefined') {
  applyLocaleToDocument();
  document.addEventListener('site:locale-change', applyLocaleToDocument);
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY && event.key !== 'ainour:locale') return;
    try {
      if (event.newValue === 'en' || event.newValue === 'fr') {
        sessionStorage.setItem(SESSION_LOCALE_KEY, event.newValue);
      } else {
        sessionStorage.removeItem(SESSION_LOCALE_KEY);
      }
    } catch {}
    applyLocaleToDocument();
    document.dispatchEvent(new CustomEvent('site:locale-change', { detail: { locale: getSiteLocale() } }));
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-site-language-toggle]');
    if (!button) return;
    const locale = getSiteLocale() === 'fr' ? 'en' : 'fr';
    setSiteLocale(locale);
    try {
      const panel = document.getElementById('ainourPanel');
      const input = document.getElementById('ainourInput');
      if (panel && !panel.hidden) {
        sessionStorage.setItem('ainour-resume-panel-after-locale-change', 'true');
        if (input?.value) sessionStorage.setItem('ainour-draft-after-locale-change', input.value);
        else sessionStorage.removeItem('ainour-draft-after-locale-change');
      } else {
        sessionStorage.removeItem('ainour-resume-panel-after-locale-change');
        sessionStorage.removeItem('ainour-draft-after-locale-change');
      }
    } catch {}
    if (document.body?.classList.contains('ready')) {
      try {
        sessionStorage.setItem(RESUME_KEY, 'true');
        sessionStorage.setItem(RESUME_HASH_KEY, location.hash.startsWith('#/') ? location.hash : '#/home');
      } catch {}
    }
    document.documentElement.lang = locale;
    document.documentElement.dataset.siteLocale = locale;
    document.dispatchEvent(new CustomEvent('site:locale-change', { detail: { locale } }));
    location.reload();
  });
}
