import { localizedJourney, localizedProjects } from '../i18n/content.js';
import {
  ABOUT_ME_DIRECTION, ABOUT_ME_DIRECTION_FR,
  ABOUT_ME_INTRO, ABOUT_ME_INTRO_FR,
  ABOUT_ME_THINK, ABOUT_ME_THINK_FR,
  ABOUT_ME_WORK, ABOUT_ME_WORK_FR,
  SELECTED_WORK_DESCRIPTION, SELECTED_WORK_DESCRIPTION_FR
} from '../data/profile.js';

const profileFor = (locale) => locale === 'fr'
  ? { intro: ABOUT_ME_INTRO_FR, think: ABOUT_ME_THINK_FR, work: ABOUT_ME_WORK_FR, direction: ABOUT_ME_DIRECTION_FR,
      selected: SELECTED_WORK_DESCRIPTION_FR }
  : { intro: ABOUT_ME_INTRO, think: ABOUT_ME_THINK, work: ABOUT_ME_WORK, direction: ABOUT_ME_DIRECTION,
      selected: SELECTED_WORK_DESCRIPTION };

const flatten = (value) => (Array.isArray(value) ? value : [value]).filter(Boolean).join(' ');

export function createPortfolioPresentation({ locale = 'en', scope = 'all' } = {}) {
  const profile = profileFor(locale);
  const { chapters } = localizedJourney(locale);
  const projects = localizedProjects(locale);
  const steps = [];
  const add = (step) => steps.push({ ...step, facts: flatten(step.facts).slice(0, 1500) });

  if (scope === 'all' || scope === 'me') {
    add({ id: 'me:intro', subject: locale === 'fr' ? 'Mon profil et mon parcours' : 'Me and my background',
      targetId: 'section:me', navigation: { type: 'navigate', section: 'me', route: '/me', waitForTarget: 'section:me' }, facts: profile.intro });
  }
  if (scope === 'all' || scope === 'brain') {
    add({ id: 'brain:thinking', subject: locale === 'fr' ? 'Ma façon de réfléchir' : 'How I think',
      targetId: 'brain-panel:think', navigation: { type: 'navigate', section: 'brain', route: '/me/brain', waitForTarget: 'brain-panel:think' }, facts: profile.think });
    add({ id: 'brain:work', subject: locale === 'fr' ? 'Ma façon de travailler' : 'How I work',
      targetId: 'brain-panel:work', facts: profile.work });
    add({ id: 'brain:direction', subject: locale === 'fr' ? 'Mes objectifs professionnels' : 'My professional direction',
      targetId: 'brain-panel:direction', facts: profile.direction });
  }
  if (scope === 'all' || scope === 'journey') {
    for (const chapter of chapters) add({ id: `journey:${chapter.id}`, subject: chapter.title,
      targetId: `journey-chapter:${chapter.id}`,
      navigation: { type: 'openJourneyChapter', chapterId: chapter.id, route: `/journey/${chapter.id}`, waitForTarget: `journey-chapter:${chapter.id}` },
      facts: [...(chapter.paragraphs || []), chapter.direction] });
  }
  if (scope === 'all' || scope === 'projects') {
    add({ id: 'selected-work', subject: locale === 'fr' ? 'Projets choisis' : 'Selected work',
      targetId: 'section:projects', navigation: { type: 'navigate', section: 'projects', route: '/projects', waitForTarget: 'section:projects' },
      facts: profile.selected });
    for (const project of projects) {
      const first = (value) => Array.isArray(value) ? value.slice(0, 2) : value;
      const base = { projectId: project.id, open: { type: 'openProject', projectId: project.id, route: `/projects/${project.id}`,
        waitForTarget: `project:${project.id}` } };
      add({ projectId: project.id, id: `project:${project.id}:what`, subject: project.title, targetId: `project-overview:${project.id}:what`,
        navigation: base.open, facts: [project.description, project.overview?.whatItIs] });
      add({ projectId: project.id, id: `project:${project.id}:challenges`, subject: locale === 'fr' ? 'Le défi d’affaires' : 'The business challenge',
        targetId: `project-overview:${project.id}:challenges`, facts: first(project.overview?.challenges) });
      add({ projectId: project.id, id: `project:${project.id}:contribution`, subject: locale === 'fr' ? 'Ma contribution' : 'My contribution',
        targetId: `project-contribution:${project.id}`, facts: project.overview?.contribution?.lead });
      add({ projectId: project.id, id: `project:${project.id}:value`, subject: locale === 'fr' ? 'La valeur commerciale' : 'The business value',
        targetId: `project-overview:${project.id}:value`, facts: first(project.overview?.value) });
    }
  }
  return steps;
}

export function portfolioStepPrompt(step, { locale = 'en', progress = 1, total = 1, opening = false, resume = false } = {}) {
  if (!step) return '';
  const language = locale === 'fr' ? 'French' : 'English';
  return `[Portfolio presentation segment ${progress}/${total}: ${step.subject}]\n` +
    `Speak in ${language}, in 2–3 concise natural sentences. Use only these verified portfolio facts; translate faithfully when needed and do not add claims. ` +
    `${resume ? 'Resume the current segment from the unfinished point; do not repeat facts already delivered.'
      : opening ? 'Begin the tour with this segment; do not preview later sections.' : 'Connect this segment naturally to the previous one.'} ` +
    `The interface is already on the relevant surface and will synchronize its visual cue to the first scheduled audio segment. No tools and no navigation.\n${step.facts}`;
}
