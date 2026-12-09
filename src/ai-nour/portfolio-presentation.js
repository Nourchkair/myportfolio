import { localizedJourney, localizedProjects } from '../i18n/content.js';
import { presentationCheckIn, presentationOpening, presentationSummary } from './presentation-copy.js';

const flatten = (value) => (Array.isArray(value) ? value : [value]).filter(Boolean).join(' ');

export function createPortfolioPresentation({ locale = 'en', scope = 'all', interest = '' } = {}) {
  const facts = (key) => presentationSummary(key, locale);
  const { chapters } = localizedJourney(locale);
  const projects = localizedProjects(locale);
  const steps = [];
  const add = (step) => steps.push({ ...step, facts: flatten(step.facts).slice(0, 1500) });

  if (['all', 'intro', 'career', 'me'].includes(scope)) {
    add({ id: 'me:intro', subject: locale === 'fr' ? 'Le parcours de Nour' : 'Nour’s background',
      targetId: 'section:me', navigation: { type: 'navigate', section: 'me', route: '/me', waitForTarget: 'section:me' }, facts: facts('intro') });
  }
  if (['all', 'intro', 'brain'].includes(scope)) {
    add({ id: 'brain:thinking', subject: locale === 'fr' ? 'Comment Nour réfléchit' : 'How Nour thinks',
      targetId: 'brain-panel:think', navigation: { type: 'navigate', section: 'brain', route: '/me/brain', waitForTarget: 'brain-panel:think' }, facts: facts('thinking') });
    add({ id: 'brain:work', subject: locale === 'fr' ? 'Comment Nour travaille' : 'How Nour works',
      targetId: 'brain-panel:work', facts: facts('work') });
    add({ id: 'brain:direction', subject: locale === 'fr' ? 'Les objectifs de Nour' : 'Nour’s professional direction',
      targetId: 'brain-panel:direction', facts: facts('direction') });
  }
  if (['all', 'intro', 'career', 'journey'].includes(scope)) {
    for (const chapter of chapters) add({ id: `journey:${chapter.id}`,
      subject: chapter.id === 'direction' ? (locale === 'fr' ? 'Les objectifs de Nour' : 'Where Nour is heading')
        : chapter.id === 'education' ? (locale === 'fr' ? 'La formation de Nour' : 'Nour’s education') : chapter.title,
      targetId: `journey-chapter:${chapter.id}`,
      navigation: { type: 'openJourneyChapter', chapterId: chapter.id, route: `/journey/${chapter.id}`, waitForTarget: `journey-chapter:${chapter.id}` },
      facts: facts(chapter.id) });
  }
  if (['all', 'intro', 'projects'].includes(scope)) {
    add({ id: 'selected-work', subject: locale === 'fr' ? 'Projets choisis' : 'Selected work',
      targetId: 'section:projects', navigation: { type: 'navigate', section: 'projects', route: '/projects', waitForTarget: 'section:projects' },
      facts: facts('selected') });
  }
  if (scope === 'all' || scope === 'projects' || scope.startsWith('project:')) {
    for (const project of projects.filter(({ id }) => !scope.startsWith('project:') || scope === `project:${id}`)) {
      const first = (value) => Array.isArray(value) ? value.slice(0, 2) : value;
      const base = { projectId: project.id, open: { type: 'openProject', projectId: project.id, route: `/projects/${project.id}`,
        waitForTarget: `project:${project.id}` } };
      add({ projectId: project.id, id: `project:${project.id}:what`, subject: project.title, targetId: `project-overview:${project.id}:what`,
        navigation: base.open, facts: [project.description, project.overview?.whatItIs] });
      add({ projectId: project.id, id: `project:${project.id}:challenges`, subject: locale === 'fr' ? 'Le défi d’affaires' : 'The business challenge',
        targetId: `project-overview:${project.id}:challenges`, facts: first(project.overview?.challenges) });
      add({ projectId: project.id, id: `project:${project.id}:contribution`, subject: locale === 'fr' ? 'La contribution de Nour' : 'Nour’s contribution',
        targetId: `project-contribution:${project.id}`, facts: facts(project.id) });
      add({ projectId: project.id, id: `project:${project.id}:value`, subject: locale === 'fr' ? 'La valeur commerciale' : 'The business value',
        targetId: `project-overview:${project.id}:value`, facts: first(project.overview?.value) });
      if (scope.startsWith('project:')) {
        for (const node of project.flow?.nodes || []) {
          const targetId = `flow-node:${project.id}:${node.id}`;
          add({ projectId: project.id, id: targetId, subject: node.title, targetId,
            navigation: { type: 'openProjectFlow', projectId: project.id, nodeId: node.id, waitForTarget: targetId },
            facts: node.explanation || node.visible });
        }
      }
    }
  }
  if (scope === 'intro') {
    const candidates = prioritizePresentationSteps(steps.slice(1), interest);
    const preferred = candidates[0];
    const base = [steps[0], preferred, steps.find(({ id }) => id === 'journey:sales'),
      steps.find(({ id }) => id === 'selected-work')];
    return [...new Set(base.filter(Boolean))];
  }
  return steps;
}

export function prioritizePresentationSteps(steps, interest) {
  const text = String(interest || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
  const groups = [
    [/\b(sales|commercial\w*|vente\w*|prospection)\b/, /journey:sales|acquisition|:value$/],
    [/\b(architecture|technical|technique|implementation|workflow|integration\w*|flux)\b/, /^flow-node:|:what$|brain:work/],
    [/\b(contribution\w*|apport|individual|personnel\w*)\b/, /:contribution$/],
    [/\b(consult\w*|strategy|strateg\w*|business)\b/, /^brain:|:challenges$|:value$/],
    [/\b(career|recruit\w*|experience|parcours|formation|background)\b/, /^journey:|^me:/]
  ];
  const active = groups.filter(([words]) => words.test(text));
  if (!active.length) return steps;
  const score = (step) => active.filter(([, ids]) => ids.test(step.id)).length;
  return [...steps].sort((first, second) => score(second) - score(first));
}

export function presentationControlFor(message) {
  const text = String(message || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/[.!?]+$/, '');
  if (/^(stop (?:the )?(?:presentation|tour|presenting)|arrete[rz]? (?:la presentation|la visite))$/.test(text)) return 'end';
  if (/^(pause(?: (?:the )?(?:presentation|tour))?|mets? (?:la presentation )?en pause)$/.test(text)) return 'pause';
  if (/^(resume(?: (?:the )?(?:presentation|tour))?|continue|reprends?(?: la presentation)?|continuez)$/.test(text)) return 'resume';
  if (/^(next(?: (?:section|step))?|skip|suivant|passe a la suite)$/.test(text)) return 'next';
  if (/^(previous(?: (?:section|step))?|precedent|etape precedente)$/.test(text)) return 'previous';
  return null;
}

export function portfolioStepPrompt(step, { locale = 'en', progress = 1, total = 1, opening = false, resume = false, browsing = false } = {}) {
  if (!step) return '';
  const language = locale === 'fr' ? 'French' : 'English';
  const checkIn = resume ? '' : presentationCheckIn(progress - 1, total, locale);
  return `[Portfolio presentation segment ${progress}/${total}: ${step.subject}]\n` +
    `Speak in ${language}, in 2–3 concise natural sentences after any opening. Always describe Nour and his work in the third person. Use only these verified facts and do not quote first-person portfolio copy. ` +
    `${resume ? 'Resume the current segment from the unfinished point; do not repeat facts already delivered.'
      : opening ? `Start with this welcome, then briefly introduce the first subject: ${presentationOpening(locale)}`
        : 'Connect this segment naturally to the previous one.'} ` +
    `${checkIn ? `End with one natural check-in like: ${checkIn} Then stop and listen. ` : 'Do not add another question in this segment. '}` +
    `${browsing ? 'The visitor is browsing independently. Keep narrating without claiming any particular page or visual is on screen.' : 'The interface manages the visual cue.'} No tools and no navigation.\n${step.facts}`;
}
