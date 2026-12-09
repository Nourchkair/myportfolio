import { localizedJourney, localizedProjects } from '../i18n/content.js';
import { presentationCheckIn, presentationOpening, presentationSummary } from './presentation-copy.js';
import { presentationProjectUse } from './project-fit.js?v=2';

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
        navigation: base.open, facts: [project.description, project.overview?.whatItIs].flat(),
        workflow: project.flow && { projectId: project.id, id: `project:${project.id}:flow`, subject: project.flow.title,
          targetId: `flow:${project.id}`, workflowOverview: true, facts: project.flow.intro,
          navigation: { type: 'openProjectFlow', projectId: project.id, route: `/projects/${project.id}/flow`, waitForTarget: `flow:${project.id}` } }
      });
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

export function personalizePresentation(steps, sourceSteps, [caseStudyId, relatedId], completed = 2) {
  if (!caseStudyId || steps.slice(0, completed).some(({ projectId }) => projectId)) return steps;
  const overview = sourceSteps.find(({ id }) => id === `project:${caseStudyId}:what`);
  const contribution = sourceSteps.find(({ id }) => id === `project:${caseStudyId}:contribution`);
  if (!overview?.workflow || !contribution) return steps;
  const prefix = steps.slice(0, completed);
  const remaining = steps.slice(completed);
  const projectSlots = remaining.filter(({ projectId }) => projectId).length;
  if (projectSlots < 2) return steps;
  const related = remaining.length >= 3 && sourceSteps.find(({ id }) => id === `project:${relatedId}:what`);
  const includeContribution = remaining.length >= (related ? 4 : 3);
  const caseStudy = [overview, ...(includeContribution ? [contribution] : []), overview.workflow, ...(related ? [related] : [])];
  return [...prefix, ...caseStudy, ...remaining.filter(({ projectId }) => !projectId)].slice(0, steps.length);
}

export function shortPortfolioPresentation(steps, scope, { startNodeId, walkthrough = false, caseStudyIds = [] } = {}) {
  if (startNodeId) {
    const start = steps.findIndex((step) => step.navigation?.nodeId === startNodeId);
    if (start >= 0) return steps.slice(start, start + 5);
  }
  const byId = (id) => steps.find((step) => step.id === id);
  const withWorkflow = (step) => [step, step?.workflow].filter(Boolean);
  if (scope === 'all') return personalizePresentation([
    ...['me:intro', 'brain:thinking', 'brain:work', 'journey:sales', 'journey:commercial'].map(byId).filter(Boolean),
    ...withWorkflow(byId('project:acquisition:what'))
  ], steps, caseStudyIds);
  if (scope === 'projects') return [byId('selected-work'), ...(caseStudyIds.length ? caseStudyIds : ['acquisition', 'h2ops', 'safiy'])
    .flatMap((id) => withWorkflow(byId(`project:${id}:what`)))].filter(Boolean);
  if (scope.startsWith('project:')) {
    const overview = steps.filter((step) => !step.navigation?.nodeId);
    if (walkthrough) return [overview[0], overview[0]?.workflow, ...steps.filter((step) => step.navigation?.nodeId).slice(0, 7)].filter(Boolean);
    return [...overview, overview[0]?.workflow].filter(Boolean);
  }
  return steps.slice(0, 6);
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

export function portfolioStepPrompt(step, { locale = 'en', progress = 1, total = 1, opening = false, resume = false, browsing = false, audience, connection = '' } = {}) {
  if (!step) return '';
  const language = locale === 'fr' ? 'French' : 'English';
  const checkIn = resume ? '' : presentationCheckIn(progress - 1, total, locale, audience);
  return `[Portfolio presentation segment ${progress}/${total}: ${step.subject}]\n` +
    `Speak in ${language}. Tell the visitor why one or two verified details matter in at most 40 words after any opening and before the check-in. Speak about Nour in the third person. Paraphrase; do not read the page, repeat earlier facts, or add claims. A quick light aside is welcome if it fits, but skip it rather than forcing a joke. ` +
    `${resume ? 'Resume the current segment from the unfinished point; do not repeat facts already delivered.'
      : opening ? `The first words of your reply must be this welcome. Then give one useful fact about the first subject: ${presentationOpening(locale)}`
        : 'Connect this segment naturally to the previous one.'} ` +
    `${checkIn ? `End with one natural check-in like: ${checkIn} Then stop and listen. ` : 'Do not add another question in this segment. '}` +
    `${connection ? `In one short sentence, convey this connection to the visitor’s interest: ${connection}\n` : ''}` +
    `${step.id.endsWith(':contribution') ? 'Make clear what Nour personally contributed. Distinguish the intended outcome from any verified measurement; never imply a result was measured if no metric was supplied. ' : ''}` +
    `${step.workflowOverview ? 'Explain the overall path from input to outcome: mention the main transition or branch and why it matters. Do not describe individual nodes one by one. ' : ''}` +
    `${browsing ? 'The visitor is browsing independently. Keep narrating without claiming any particular page or visual is on screen.' : 'The interface manages the visual cue. Say the key portfolio terms clearly so the visitor can locate them.'} No tools and no navigation.\n${step.facts}`;
}

export function projectConnection(tour, step) {
  const { caseStudyIds, sourceSteps, presented, locale } = tour;
  if (step.id !== `project:${step.projectId}:what` || !caseStudyIds.includes(step.projectId)) return '';
  const use = presentationProjectUse(step.projectId, locale);
  const lead = sourceSteps.find(({ id }) => id === `project:${caseStudyIds[0]}:what`);
  if (!lead || lead === step || !presented.has(lead.id)) {
    return locale === 'fr' ? `Ce projet rejoint votre intérêt : il vise à ${use}.`
      : `This connects to your interest: the project helps ${use}.`;
  }
  const leadUse = presentationProjectUse(lead.projectId, locale);
  return locale === 'fr' ? `${lead.subject} vise à ${leadUse}; ${step.subject} vise plutôt à ${use}.`
    : `${lead.subject} helps ${leadUse}; ${step.subject} instead helps ${use}.`;
}

export function portfolioRecap({ sourceSteps, presented, caseStudyIds, priority, locale }) {
  if (!presented.size) return null;
  const fr = locale === 'fr';
  const heading = fr ? 'Récapitulatif de la visite' : 'Tour recap';
  const byId = (id) => sourceSteps.find((step) => step.id === id);
  const shown = [...presented].map(byId).filter(Boolean);
  const lead = caseStudyIds.map((id) => byId(`project:${id}:what`)).find((step) => step && presented.has(step.id)) ||
    shown.find(({ projectId }) => projectId);
  const overview = lead && byId(`project:${lead.projectId}:what`);
  const visitorPriority = priority && (fr ? `Votre priorité : « ${priority} »` : `Your priority: “${priority}”`);
  if (!overview) {
    const highlight = shown.at(-1);
    const linked = shown.findLast(({ navigation }) => navigation?.route);
    return { content: [heading, visitorPriority, highlight?.facts].filter(Boolean).join('\n'),
      links: linked ? [{ label: linked.subject, route: linked.navigation.route }] : [] };
  }
  const contribution = byId(`project:${lead.projectId}:contribution`);
  const use = presentationProjectUse(lead.projectId, locale);
  return {
    content: [heading, visitorPriority, fr ? `${overview.subject} vise à ${use}.` : `${overview.subject} helps ${use}.`,
      contribution?.facts].filter(Boolean).join('\n'),
    links: [
      { label: overview.subject, route: overview.navigation.route },
      ...(overview.workflow ? [{ label: fr ? 'Voir le flux de travail' : 'View workflow', route: overview.workflow.navigation.route }] : [])
    ]
  };
}
