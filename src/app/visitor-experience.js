import {
  GITHUB_URL, LINKEDIN_URL,
  PROFILE_POSITIONING, PROFILE_POSITIONING_FR, PROFILE_PROOF, PROFILE_PROOF_FR
} from '../data/profile.js';
import { localizedJourney, localizedProjects } from '../i18n/content.js';

const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const text = (value) => Array.isArray(value) ? value[0] || '' : value || '';
const routeLink = (route) => `#${route}`;

export function renderProfessionalQuickView(locale = 'en') {
  const fr = locale === 'fr';
  const journey = localizedJourney(locale);
  const projects = localizedProjects(locale);
  const chapterById = new Map(journey.chapters.map((chapter) => [chapter.id, chapter]));
  const achievementChapters = ['sales', 'commercial']
    .map((id) => chapterById.get(id))
    .filter(Boolean);
  const experienceChapters = ['commercial', 'technology', 'sales']
    .map((id) => chapterById.get(id))
    .filter(Boolean);
  const capabilitySet = new Set();
  const capabilities = experienceChapters.flatMap(({ capabilities: items = [] }) => items)
    .filter((item) => {
      const key = String(item).toLocaleLowerCase();
      if (capabilitySet.has(key)) return false;
      capabilitySet.add(key);
      return true;
    }).slice(0, 9);
  const selectedProjects = ['acquisition', 'h2ops', 'communications']
    .map((id) => projects.find((project) => project.id === id))
    .filter(Boolean);
  const copy = fr ? {
    eyebrow: 'Aperçu professionnel',
    title: 'Nour Chkair',
    positioning: PROFILE_POSITIONING_FR,
    proof: PROFILE_PROOF_FR,
    explore: 'Voir le portfolio immersif',
    contact: 'Contacter Nour',
    resume: 'Télécharger mon CV',
    linkedin: 'LinkedIn',
    github: 'GitHub',
    achievements: 'Repères commerciaux',
    experience: 'Expérience pertinente',
    capabilities: 'Compétences clés',
    projects: 'Projets choisis',
    projectLink: 'Découvrir le projet',
    workflow: 'Voir le processus',
    journey: 'Voir le parcours complet',
    caseStudy: 'Comment Nour OS et Nupa fonctionnent',
    outcomesNote: 'Les résultats sont présentés selon les sources du portfolio; consultez chaque étape pour le contexte.',
    noRoles: 'Expérience'
  } : {
    eyebrow: 'Professional Quick View',
    title: 'Nour Chkair',
    positioning: PROFILE_POSITIONING,
    proof: PROFILE_PROOF,
    explore: 'Explore the immersive portfolio',
    contact: 'Contact Nour',
    resume: 'Download résumé',
    linkedin: 'LinkedIn',
    github: 'GitHub',
    achievements: 'Commercial milestones',
    experience: 'Relevant experience',
    capabilities: 'Core capabilities',
    projects: 'Selected projects',
    projectLink: 'Explore project',
    workflow: 'View workflow',
    journey: 'Explore the full experience',
    caseStudy: 'How Nour OS and Nupa work',
    outcomesNote: 'Results are presented from portfolio source material; open each chapter for context.',
    noRoles: 'Experience'
  };
  const achievementMarkup = achievementChapters.flatMap((chapter) =>
    (chapter.milestones || []).map((milestone) => `
      <li class="visitor-brief-metric">
        <strong>${escapeHTML(milestone.value)}</strong>
        <span>${escapeHTML(milestone.label)}</span>
        <a href="${routeLink(`/journey/${chapter.id}`)}" aria-label="${escapeHTML(
          fr ? `Contexte : ${chapter.title}` : `Context: ${chapter.title}`
        )}">↗</a>
      </li>`)).join('');
  const experienceMarkup = experienceChapters.map((chapter) => `
    <article class="visitor-brief-experience">
      <div class="visitor-brief-section-heading">
        <div>
          <p class="visitor-brief-overline">${escapeHTML(chapter.period)}</p>
          <h3>${escapeHTML(chapter.title)}</h3>
        </div>
        <a class="visitor-brief-text-link" href="${routeLink(`/journey/${chapter.id}`)}">${escapeHTML(copy.journey)} ↗</a>
      </div>
      <p>${escapeHTML(text(chapter.paragraphs))}</p>
      <ul class="visitor-brief-roles">${(chapter.roles || []).map((role) => `
        <li><strong>${escapeHTML(role.org)}</strong><span>${escapeHTML(role.role)} · ${escapeHTML(role.period)}</span></li>`
      ).join('')}</ul>
    </article>`).join('');
  const projectMarkup = selectedProjects.map((project) => `
    <article class="visitor-brief-project">
      <p class="visitor-brief-overline">${escapeHTML(project.category)}</p>
      <h3>${escapeHTML(project.title)}</h3>
      <p>${escapeHTML(text(project.overview?.whatItIs) || project.description)}</p>
      <div class="visitor-brief-project-actions">
        <a class="visitor-brief-text-link" href="${routeLink(`/projects/${project.id}`)}">${escapeHTML(copy.projectLink)} ↗</a>
        ${project.flow ? `<a class="visitor-brief-text-link" href="${routeLink(`/projects/${project.id}/flow`)}">${escapeHTML(copy.workflow)} ↗</a>` : ''}
      </div>
    </article>`).join('');

  return `
    <article class="visitor-brief-content visitor-brief-content--quick" aria-labelledby="visitorBriefTitle">
      <header class="visitor-brief-hero">
        <p class="visitor-brief-overline">${escapeHTML(copy.eyebrow)}</p>
        <h1 id="visitorBriefTitle" tabindex="-1">${escapeHTML(copy.title)}</h1>
        <p class="visitor-brief-positioning">${escapeHTML(copy.positioning)}</p>
        <p class="visitor-brief-proof">${escapeHTML(copy.proof)}</p>
        <div class="visitor-brief-actions">
          <a class="visitor-brief-button visitor-brief-button--primary" href="${routeLink('/home')}">${escapeHTML(copy.explore)}</a>
          <a class="visitor-brief-button" href="${routeLink('/contact')}">${escapeHTML(copy.contact)}</a>
          <a class="visitor-brief-button" href="assets/Nour_Chkair-Resume.pdf" download="Nour_Chkair-Resume.pdf">${escapeHTML(copy.resume)}</a>
        </div>
      </header>
      <section class="visitor-brief-section" aria-labelledby="visitorBriefAchievements">
        <div class="visitor-brief-section-heading">
          <h2 id="visitorBriefAchievements">${escapeHTML(copy.achievements)}</h2>
          <p>${escapeHTML(copy.outcomesNote)}</p>
        </div>
        <ul class="visitor-brief-metrics">${achievementMarkup}</ul>
      </section>
      <section class="visitor-brief-section" aria-labelledby="visitorBriefExperience">
        <div class="visitor-brief-section-heading"><h2 id="visitorBriefExperience">${escapeHTML(copy.experience)}</h2></div>
        <div class="visitor-brief-experience-grid">${experienceMarkup}</div>
      </section>
      <section class="visitor-brief-section" aria-labelledby="visitorBriefCapabilities">
        <h2 id="visitorBriefCapabilities">${escapeHTML(copy.capabilities)}</h2>
        <ul class="visitor-brief-capabilities">${capabilities.map((item) => `<li>${escapeHTML(item)}</li>`).join('')}</ul>
      </section>
      <section class="visitor-brief-section" aria-labelledby="visitorBriefProjects">
        <div class="visitor-brief-section-heading"><h2 id="visitorBriefProjects">${escapeHTML(copy.projects)}</h2></div>
        <div class="visitor-brief-project-grid">${projectMarkup}</div>
        <a class="visitor-brief-text-link" href="${routeLink('/case-study/nour-os-nupa')}">${escapeHTML(copy.caseStudy)} ↗</a>
      </section>
      <footer class="visitor-brief-footer">
        <p>${escapeHTML(fr ? 'Pour discuter d’un rôle ou d’un mandat :' : 'For roles or consulting conversations:')}</p>
        <div class="visitor-brief-actions">
          <a class="visitor-brief-text-link" href="${escapeHTML(LINKEDIN_URL)}" target="_blank" rel="noopener noreferrer">${escapeHTML(copy.linkedin)} ↗</a>
          <a class="visitor-brief-text-link" href="${escapeHTML(GITHUB_URL)}" target="_blank" rel="noopener noreferrer">${escapeHTML(copy.github)} ↗</a>
          <a class="visitor-brief-text-link" href="${routeLink('/contact')}">${escapeHTML(copy.contact)} ↗</a>
          <a class="visitor-brief-text-link" href="assets/Nour_Chkair-Resume.pdf" download="Nour_Chkair-Resume.pdf">${escapeHTML(copy.resume)} ↓</a>
        </div>
      </footer>
    </article>`;
}
export function renderNupaCaseStudy(locale = 'en') {
  const fr = locale === 'fr';
  const copy = fr ? {
    eyebrow: 'Étude de cas · Portfolio web',
    title: 'Nour OS et Nupa',
    lede: 'Un portfolio immersif qui reste navigable sans assistant. Nupa est une couche facultative pour poser des questions et explorer des présentations guidées.',
    explore: 'Ouvrir l’aperçu professionnel',
    acquisition: 'Voir le flux d’acquisition client',
    contact: 'Contacter Nour',
    sections: [
      ['Une expérience web, pas une présentation obligatoire', 'Les cartes, les pages de parcours, les projets et les flux interactifs sont accessibles par navigation indépendante. Une présentation guidée complète l’expérience; elle ne remplace pas le site.'],
      ['Nupa dans le même espace', 'L’assistant peut répondre à des questions sur le portfolio et utiliser la navigation partagée pour présenter les sections correspondantes. Le visiteur peut interrompre, parcourir les pages et revenir à la présentation.'],
      ['Limites et disponibilité', 'Les conversations demandent un consentement distinct. La voix et les services connectés dépendent de la configuration et de l’accès au moment de la visite. Cette étude ne prétend pas qu’une session vocale en direct, un déploiement précis ou un résultat mesuré a été validé.']
    ]
  } : {
    eyebrow: 'Case study · Website experience',
    title: 'Nour OS & Nupa',
    lede: 'An immersive portfolio that remains browsable without an assistant. Nupa is an optional layer for questions and guided presentations.',
    explore: 'Open Professional Quick View',
    acquisition: 'Explore the Customer Acquisition workflow',
    contact: 'Contact Nour',
    sections: [
      ['A website, not a required presentation', 'The cards, professional journey, projects and interactive workflows are available through independent navigation. A guided presentation complements the experience; it does not replace the site.'],
      ['Nupa in the same experience', 'The assistant can answer portfolio questions and use the shared navigation executor to present relevant sections. Visitors can interrupt, browse independently and return to a presentation.'],
      ['Boundaries and availability', 'Conversations require separate consent. Voice and connected services depend on access and runtime configuration at the time of a visit. This case study does not claim a live voice session, a particular deployment state or measured visitor outcomes.']
    ]
  };
  return `
    <article class="visitor-brief-content visitor-brief-content--case-study" aria-labelledby="visitorBriefTitle">
      <header class="visitor-brief-hero">
        <p class="visitor-brief-overline">${escapeHTML(copy.eyebrow)}</p>
        <h1 id="visitorBriefTitle" tabindex="-1">${escapeHTML(copy.title)}</h1>
        <p class="visitor-brief-positioning">${escapeHTML(copy.lede)}</p>
        <div class="visitor-brief-actions">
          <a class="visitor-brief-button visitor-brief-button--primary" href="${routeLink('/professional-overview')}">${escapeHTML(copy.explore)}</a>
          <a class="visitor-brief-button" href="${routeLink('/projects/acquisition/flow')}">${escapeHTML(copy.acquisition)}</a>
          <a class="visitor-brief-button" href="${routeLink('/contact')}">${escapeHTML(copy.contact)}</a>
        </div>
      </header>
      <div class="visitor-brief-case-sections">
        ${copy.sections.map(([heading, body], index) => `
          <section class="visitor-brief-section" aria-labelledby="visitorBriefCase${index}">
            <h2 id="visitorBriefCase${index}">${escapeHTML(heading)}</h2>
            <p>${escapeHTML(body)}</p>
          </section>`).join('')}
      </div>
      <footer class="visitor-brief-footer">
        <a class="visitor-brief-text-link" href="${routeLink('/home')}">${escapeHTML(fr ? 'Retour au portfolio' : 'Back to the portfolio')} ↗</a>
      </footer>
    </article>`;
}
