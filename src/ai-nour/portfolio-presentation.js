import { localizedJourney, localizedProjects } from '../i18n/content.js';
import { LINKEDIN_URL } from '../data/profile.js';
import { presentationCheckIn, presentationOpening, presentationSummary } from './presentation-copy.js?v=10';
import { presentationProjectUse } from './project-fit.js?v=3';

const flatten = (value) => (Array.isArray(value) ? value : [value]).filter(Boolean).join(' ');

export function createPortfolioPresentation({ locale = 'en', scope = 'all', interest = '' } = {}) {
  if (['highlights', 'personalized'].includes(scope)) {
    return createPortfolioPresentation({ locale, scope: 'all', interest });
  }
  const facts = (key) => presentationSummary(key, locale);
  const { chapters } = localizedJourney(locale);
  const projects = localizedProjects(locale);
  const steps = [];
  const add = (step) => steps.push({
    ...step,
    facts: flatten(step.facts).slice(0, 1500),
    ...(step.workflow ? { workflow: { ...step.workflow, facts: flatten(step.workflow.facts).slice(0, 1500) } } : {})
  });

  if (['all', 'intro', 'career', 'me'].includes(scope)) {
    add({ id: 'me:intro', section: 'profile', subject: locale === 'fr' ? 'Le parcours de Nour' : 'Nour’s background',
      targetId: 'section:me', navigation: { type: 'navigate', section: 'me', route: '/me', waitForTarget: 'section:me' }, facts: facts('intro') });
  }
  if (['all', 'intro', 'brain'].includes(scope)) {
    add({ id: 'brain:thinking', section: 'profile', subject: locale === 'fr' ? 'Comment Nour réfléchit' : 'How Nour thinks',
      targetId: 'brain-panel:think', navigation: { type: 'navigate', section: 'brain', route: '/me/brain', waitForTarget: 'brain-panel:think' }, facts: facts('thinking') });
    add({ id: 'brain:work', section: 'profile', subject: locale === 'fr' ? 'Comment Nour travaille' : 'How Nour works',
      targetId: 'brain-panel:work', facts: facts('work') });
    add({ id: 'brain:direction', section: 'profile', subject: locale === 'fr' ? 'Les objectifs de Nour' : 'Nour’s professional direction',
      targetId: 'brain-panel:direction', facts: facts('direction') });
  }
  if (['all', 'intro', 'career', 'journey'].includes(scope)) {
    for (const chapter of chapters) add({ id: `journey:${chapter.id}`, section: 'journey',
      subject: chapter.id === 'direction' ? (locale === 'fr' ? 'Les objectifs de Nour' : 'Where Nour is heading')
        : chapter.id === 'education' ? (locale === 'fr' ? 'La formation de Nour' : 'Nour’s education') : chapter.title,
      targetId: `journey-chapter:${chapter.id}`,
      navigation: { type: 'openJourneyChapter', chapterId: chapter.id, route: `/journey/${chapter.id}`, waitForTarget: `journey-chapter:${chapter.id}` },
      facts: facts(chapter.id) });
  }
  if (['all', 'intro', 'projects'].includes(scope)) {
    add({ id: 'selected-work', section: 'projects', subject: locale === 'fr' ? 'Projets choisis' : 'Selected work',
      targetId: 'section:projects', navigation: { type: 'navigate', section: 'projects', route: '/projects', waitForTarget: 'section:projects' },
      facts: facts('selected') });
  }
  if (scope === 'all' || scope === 'projects' || scope.startsWith('project:')) {
    for (const project of projects.filter(({ id }) => !scope.startsWith('project:') || scope === `project:${id}`)) {
      const section = `project:${project.id}`;
      const base = { projectId: project.id, section, open: { type: 'openProject', projectId: project.id, route: `/projects/${project.id}`,
        waitForTarget: `project:${project.id}` } };
      add({ projectId: project.id, section, id: `project:${project.id}:what`, subject: project.title, targetId: `project-overview:${project.id}:what`,
        navigation: base.open, facts: [project.description, project.overview?.whatItIs].flat(),
        workflow: project.flow && { projectId: project.id, section, id: `project:${project.id}:flow`, subject: project.flow.title,
          targetId: `flow:${project.id}`, workflowOverview: true, facts: project.flow.intro,
          navigation: { type: 'openProjectFlow', projectId: project.id, route: `/projects/${project.id}/flow`, waitForTarget: `flow:${project.id}` } }
      });
      add({ projectId: project.id, section, id: `project:${project.id}:challenges`, subject: locale === 'fr' ? 'Le défi d’affaires' : 'The business challenge',
        targetId: `project-overview:${project.id}:challenges`, facts: project.overview?.challenges });
      add({ projectId: project.id, section, id: `project:${project.id}:contribution`, subject: locale === 'fr' ? 'La contribution de Nour' : 'Nour’s contribution',
        targetId: `project-contribution:${project.id}`, facts: facts(project.id) });
      add({ projectId: project.id, section, id: `project:${project.id}:value`, subject: locale === 'fr' ? 'La valeur commerciale' : 'The business value',
        targetId: `project-overview:${project.id}:value`, facts: project.overview?.value });
      if (scope.startsWith('project:')) {
        for (const node of project.flow?.nodes || []) {
          const targetId = `flow-node:${project.id}:${node.id}`;
          add({ projectId: project.id, section, id: targetId, subject: node.title, targetId,
            navigation: { type: 'openProjectFlow', projectId: project.id, nodeId: node.id, waitForTarget: targetId },
            facts: node.explanation || node.visible });
        }
      }
    }
  }
  if (scope === 'all') {
    add({ id: 'contact', section: 'contact', subject: locale === 'fr' ? 'Contacter Nour' : 'Contact Nour',
      targetId: 'section:contact', navigation: { type: 'navigate', section: 'contact', route: '/contact', waitForTarget: 'section:contact' },
      facts: facts('contact') });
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

// The public presentation is always the full portfolio. Focus changes order
// and emphasis inside each section, never coverage.
export function fullPortfolioPresentation(steps, { focus = '', caseStudyIds = [], excludedProjectIds = [] } = {}) {
  const expanded = reorderRemainingProjects(expandWorkflows(steps), caseStudyIds, 0, excludedProjectIds);
  const profile = expanded.filter(({ section }) => section === 'profile');
  const journey = prioritizePresentationSteps(expanded.filter(({ section }) => section === 'journey'), focus);
  const projects = expanded.filter(({ section }) => section === 'projects' || section?.startsWith('project:'));
  const contact = expanded.filter(({ section }) => section === 'contact');
  return [...profile, ...journey, ...projects, ...contact];
}

// Six check-ins at section boundaries: after the profile, the Journey, the
// Selected Work overview, the first project, the second project and the
// fourth project. Questions cover clarity, depth and pace, not just topic.
export function leanPortfolioPresentation(steps, {
  locale = 'en', interest = '', deepProjectIds = [], briefProjectIds = []
} = {}) {
  const byId = new Map((steps || []).map((step) => [step.id, step]));
  const selected = [];
  const seen = new Set();
  const push = (step, extra = {}) => {
    if (!step || seen.has(step.id)) return;
    seen.add(step.id);
    selected.push({ ...step, checkIn: false, ...extra });
  };
  push(byId.get('me:intro'));
  const journeyCandidates = (steps || []).filter(({ section, id }) =>
    section === 'journey' && id !== 'journey:education' && id !== 'journey:direction');
  for (const step of prioritizePresentationSteps(journeyCandidates, interest).slice(0, 3)) push(step);
  push(byId.get('selected-work'));
  const deep = [...new Set(deepProjectIds)].filter((id) => byId.has(`project:${id}:what`)).slice(0, 2);
  const brief = [...new Set(briefProjectIds)].filter((id) => !deep.includes(id) && byId.has(`project:${id}:what`)).slice(0, 3);
  for (const id of deep) {
    for (const suffix of ['what', 'contribution', 'value']) push(byId.get(`project:${id}:${suffix}`), { deepProject: true });
  }
  for (const id of brief) push(byId.get(`project:${id}:what`), { briefProject: true });
  push(byId.get('journey:direction'));
  push(byId.get('contact'));
  const checkInIds = new Set();
  const lastJourney = selected.filter(({ section }) => section === 'journey').at(-1);
  if (lastJourney) checkInIds.add(lastJourney.id);
  for (const id of deep.slice(0, 2)) {
    const value = byId.get(`project:${id}:value`);
    if (value) checkInIds.add(value.id);
  }
  for (const step of selected) step.checkIn = checkInIds.has(step.id);
  return selected;
}

export function presentationCheckInFor(steps, index, locale, audience, focusKey = 'balanced') {
  const step = steps?.[index];
  const next = steps?.[index + 1];
  if (!step || !next || step.section === next.section || step.checkIn === false) return null;
  const projectSections = [...new Set(steps.map(({ section }) => section)
    .filter((section) => section?.startsWith('project:')))];
  const stage = step.section === 'profile' ? 'profile'
    : step.section === 'journey' ? 'background'
      : step.section === 'projects' ? 'selected'
        : step.section === projectSections[0] ? 'depth'
          : step.section === projectSections[1] ? 'clarity'
            : step.section === projectSections[3] ? 'pace' : '';
  if (!stage) return null;
  const copy = presentationCheckIn(stage, locale, audience, focusKey);
  return copy ? { stage, ...copy } : null;
}

export function presentationCheckInCount(steps, locale = 'en', audience = 'balanced', focusKey = 'balanced') {
  if (!Array.isArray(steps)) return 0;
  let count = 0;
  for (let index = 0; index < steps.length; index += 1) {
    if (presentationCheckInFor(steps, index, locale, audience, focusKey)) count += 1;
  }
  return count;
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

export function personalizePresentation(
  steps, sourceSteps, caseStudyIds = [], completed = 2,
  { excludedProjectIds = [], maxProjects = 2, prioritizeRequested = false } = {}
) {
  const sourceProjectIds = new Set(sourceSteps.filter(({ projectId }) => projectId).map(({ projectId }) => projectId));
  const plannedProjectIds = new Set(steps.filter(({ projectId }) => projectId).map(({ projectId }) => projectId));
  const comprehensive = [...sourceProjectIds].every((id) => plannedProjectIds.has(id));
  if (comprehensive) {
    return reorderRemainingProjects(steps, caseStudyIds, completed, excludedProjectIds, prioritizeRequested);
  }

  // Focused itineraries may exchange upcoming case-study groups. Preserve a
  // partially presented project unless the visitor explicitly excludes it.
  const prefixLength = Math.max(0, Math.min(steps.length, Number(completed) || 0));
  const prefix = steps.slice(0, prefixLength);
  const remaining = steps.slice(prefixLength);
  const excluded = new Set(excludedProjectIds);
  const activeProject = prefix.at(-1)?.projectId;
  const activeSteps = activeProject && !excluded.has(activeProject)
    ? remaining.filter(({ projectId }) => projectId === activeProject) : [];
  const selectedIds = [...new Set(caseStudyIds)].filter((id) => id && !excluded.has(id) && id !== activeProject)
    .slice(0, Math.max(0, Number(maxProjects) || 0));
  const focusedSteps = selectedIds.flatMap((id) => {
    const overview = sourceSteps.find(({ id: stepId }) => stepId === `project:${id}:what`);
    const contribution = sourceSteps.find(({ id: stepId }) => stepId === `project:${id}:contribution`);
    return overview ? [overview, ...(contribution ? [contribution] : []), ...(overview.workflow ? [overview.workflow] : [])] : [];
  });
  if (!selectedIds.length && !excluded.size) return steps;
  const retainedProjects = selectedIds.length ? focusedSteps : remaining.filter(({ projectId }) =>
    projectId && !excluded.has(projectId) && projectId !== activeProject);
  const nonProjects = remaining.filter(({ projectId }) => !projectId);
  const next = [...prefix, ...activeSteps, ...retainedProjects, ...nonProjects];
  return next.length > steps.length ? next.slice(0, steps.length) : next;
}

function reorderRemainingProjects(steps, projectOrder = [], completed = 0, excludedProjectIds = [], prioritizeRequested = false) {
  const prefixLength = Math.max(0, Math.min(steps.length, Number(completed) || 0));
  const prefix = steps.slice(0, prefixLength);
  const remaining = steps.slice(prefixLength);
  const excluded = new Set(excludedProjectIds);
  const projectSteps = remaining.filter(({ projectId }) => projectId && !excluded.has(projectId));
  if (!projectSteps.length && !excluded.size) return steps;

  const firstProject = remaining.findIndex(({ projectId }) => projectId);
  const beforeProjects = firstProject < 0 ? remaining : remaining.slice(0, firstProject);
  const afterProjects = firstProject < 0 ? [] : remaining.slice(firstProject).filter(({ projectId }) => !projectId);
  const groups = new Map();
  for (const step of projectSteps) {
    if (!groups.has(step.projectId)) groups.set(step.projectId, []);
    groups.get(step.projectId).push(step);
  }

  const activeProject = prefix.at(-1)?.projectId;
  const preferredIds = [...new Set([activeProject, ...projectOrder].filter((id) => groups.has(id)))];
  const originalIds = [...groups.keys()];
  const orderedIds = [...preferredIds, ...originalIds.filter((id) => !preferredIds.includes(id))];
  const ordered = orderedIds.flatMap((id) => groups.get(id));
  const prioritized = prioritizeRequested && projectOrder.length
    ? preferredIds.flatMap((id) => groups.get(id))
    : [];
  const reorderedRemainingProjects = prioritizeRequested && projectOrder.length
    ? originalIds.filter((id) => !preferredIds.includes(id)).flatMap((id) => groups.get(id))
    : ordered;
  const next = prioritized.length
    ? [...prefix, ...prioritized, ...beforeProjects, ...reorderedRemainingProjects, ...afterProjects]
    : [...prefix, ...beforeProjects, ...ordered, ...afterProjects];
  return next.length === steps.length && next.every((step, index) => step === steps[index]) ? steps : next;
}

function expandWorkflows(steps) {
  const workflows = new Map();
  const lastProjectStep = new Map();
  for (const [index, step] of steps.entries()) {
    if (step.projectId) lastProjectStep.set(step.projectId, index);
    if (step.workflow) workflows.set(step.projectId, step.workflow);
  }
  return steps.flatMap((step, index) => [
    step,
    ...(step.projectId && lastProjectStep.get(step.projectId) === index && workflows.has(step.projectId)
      ? [workflows.get(step.projectId)] : [])
  ]);
}

export function portfolioPresentationForScope(steps, scope, {
  startNodeId, walkthrough = false, caseStudyIds = [], excludedProjectIds = [], interest = ''
} = {}) {
  if (startNodeId) {
    const start = steps.findIndex((step) => step.navigation?.nodeId === startNodeId);
    if (start >= 0) return steps.slice(start, start + 5);
  }
  const byId = (id) => steps.find((step) => step.id === id);
  const withWorkflow = (step) => [step, step?.workflow].filter(Boolean);
  if (scope === 'highlights') return personalizePresentation([
    ...['me:intro', 'brain:thinking', 'brain:work', 'journey:sales', 'journey:commercial'].map(byId).filter(Boolean),
    ...withWorkflow(byId('project:acquisition:what'))
  ], steps, caseStudyIds.slice(0, 1), 2, { excludedProjectIds, maxProjects: 1 });
  if (scope === 'personalized') {
    const byId = (id) => steps.find((step) => step.id === id);
    const profile = prioritizePresentationSteps(steps.filter(({ projectId, id }) =>
      !projectId && id !== 'selected-work' && id !== 'me:intro'), interest)
      .slice(0, 2);
    const selectedProjects = caseStudyIds.filter((id) => !excludedProjectIds.includes(id)).slice(0, 2);
    if (!selectedProjects.length) {
      return portfolioPresentationForScope(steps, 'highlights', { caseStudyIds, excludedProjectIds });
    }
    return [
      byId('me:intro'),
      ...profile,
      byId('selected-work'),
      ...selectedProjects.flatMap((id) => {
        const overview = byId(`project:${id}:what`);
        return [overview, byId(`project:${id}:contribution`), overview?.workflow];
      })
    ].filter(Boolean);
  }
  if (scope === 'all' || scope === 'projects') {
    return reorderRemainingProjects(expandWorkflows(steps), caseStudyIds, 0, excludedProjectIds);
  }
  if (scope.startsWith('project:')) {
    const overview = steps.filter((step) => !step.navigation?.nodeId);
    if (walkthrough) return [...overview, overview[0]?.workflow, ...steps.filter((step) => step.navigation?.nodeId)].filter(Boolean);
    return [...overview, overview[0]?.workflow].filter(Boolean);
  }
  // Named scope plans (career, journey, brain, me and intro) are already
  // deliberately bounded; never truncate a scope after constructing it.
  return steps;
}

// Kept as an internal compatibility alias; comprehensive scopes now return
// their full itinerary rather than a shortened highlights subset.
export function shortPortfolioPresentation(steps, scope, options) {
  return portfolioPresentationForScope(steps, scope, options);
}

export function presentationControlFor(message) {
  const text = String(message || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/[.!?]+$/, '');
  if (/^(stop (?:the )?(?:presentation|tour|presenting)|arrete[rz]? (?:la presentation|la visite))$/.test(text)) return 'end';
  if (/^(pause(?: (?:the )?(?:presentation|tour))?|mets? (?:la presentation )?en pause)$/.test(text)) return 'pause';
  if (/^(resume(?: (?:the )?(?:presentation|tour))?|continue|reprends?(?: la presentation)?|continuez)$/.test(text)) return 'resume';
  if (/^(next(?: step)?|suivant|passe a la suite)$/.test(text)) return 'next';
  if (/^(previous(?: step)?|precedent|etape precedente)$/.test(text)) return 'previous';
  return null;
}

export function portfolioStepPrompt(step, { locale = 'en', progress = 1, total = 1, opening = false, resume = false, browsing = false, connection = '', checkIn = '', checkInReplies = [], intakeSummary = '' } = {}) {
  if (!step) return '';
  const language = locale === 'fr' ? 'French' : 'English';
  const replyHint = checkIn && checkInReplies.length
    ? ` The visitor can answer in their own words${locale === 'fr' ? '; these short choices are also available: ' : '; short choices are also available: '}${checkInReplies.join(', ')}.` : '';
  const depth = step.briefProject
    ? (locale === 'fr'
      ? ' Mention this project in one short sentence and offer to open it. Do not deep-dive or list its workflow.'
      : ' Mention this project in one short sentence and offer to open it. Do not deep-dive or list its workflow.')
    : step.deepProject
      ? (locale === 'fr'
        ? ' Explain in plain language what the project is, the problem it solved, Nour’s specific contribution and the outcome. Avoid workflow-node jargon unless asked.'
        : ' Explain in plain language what the project is, the problem it solved, Nour’s specific contribution and the outcome. Avoid workflow-node jargon unless asked.')
      : '';
  return `[Portfolio presentation segment ${progress}/${total}: ${step.subject}]\n` +
    `Speak in ${language}. Be direct, concise and clear. Speak as “I” for your own actions and questions; never refer to yourself as Nupa in third person. Tell the visitor why one or two verified details matter in at most 40 words after any opening and before the check-in. Speak about Nour in the third person. Paraphrase; do not read the page, do not repeat facts already said earlier in the tour, or add claims. Use a light, warm aside or a small human joke occasionally when it fits naturally; never force it, never joke at the visitor’s expense, and never let it replace a verified fact. ` +
    `${intakeSummary ? `Visitor context from the opening questions: ${intakeSummary}. Use it to choose examples and emphasis, but keep every section. ` : ''}` +
    `${depth} ` +
    `${resume ? 'Resume the current segment from the unfinished point; do not repeat facts already delivered.'
      : opening ? `The first words of your reply must be this welcome. Then give one useful fact about the first subject: ${presentationOpening(locale)}`
        : 'Connect this segment naturally to the previous one.'} ` +
    `${checkIn ? `End with one natural check-in like: ${checkIn} Then stop and listen.${replyHint} ` : 'Do not add another question in this segment. '}` +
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

export function portfolioRecap({ sourceSteps, presented, caseStudyIds = [], interestTags = [], locale, excludedProjectIds = [] }) {
  if (!presented.size) return null;
  const fr = locale === 'fr';
  const excludedIds = new Set(excludedProjectIds);
  const heading = fr ? 'Récapitulatif personnalisé' : 'Personalized visit recap';
  const sourceWithWorkflows = sourceSteps.flatMap((step) => [step, ...(step.workflow ? [step.workflow] : [])]);
  const sourceById = new Map(sourceWithWorkflows.map((step) => [step.id, step]));
  const shown = [...presented].map((id) => sourceById.get(id)).filter(Boolean);
  const { chapters } = localizedJourney(locale);
  const chapterById = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const chapterIds = [...new Set(shown.filter(({ id }) => id.startsWith('journey:')).map(({ id }) => id.slice(8)))];
  const chapterItems = chapterIds.map((id) => chapterById.get(id)).filter(Boolean);
  const experience = chapterItems.flatMap((chapter) => (chapter.roles || []).map((role) =>
    `${role.org} — ${role.role} (${role.period})`));
  const achievements = chapterItems.flatMap((chapter) => (chapter.milestones || []).map((milestone) =>
    `${milestone.value} — ${milestone.label}`));
  const projectIds = [...new Set(shown.filter(({ projectId }) => projectId).map(({ projectId }) => projectId))];
  const projects = localizedProjects(locale);
  const projectItems = projectIds.map((id) => {
    const project = projects.find((item) => item.id === id);
    if (!project) return null;
    const coveredIds = shown.filter((step) => step.projectId === id).map(({ id: stepId }) => stepId);
    const contribution = coveredIds.includes(`project:${id}:contribution`)
      ? sourceById.get(`project:${id}:contribution`)?.facts
      : '';
    const workflowCovered = coveredIds.some((stepId) => stepId === `project:${id}:flow` || stepId.startsWith(`flow-node:${id}:`));
    return { id, title: project.title, route: `/projects/${id}`, contribution, workflowCovered,
      workflowRoute: project.flow ? `/projects/${id}/flow` : null };
  }).filter(Boolean);
  const labels = {
    sales: fr ? 'vente' : 'sales',
    leadership: fr ? 'leadership' : 'leadership',
    'commercial strategy': fr ? 'stratégie commerciale' : 'commercial strategy',
    'applied AI': fr ? 'IA appliquée' : 'applied AI',
    'business systems': fr ? 'systèmes d’affaires' : 'business systems',
    operations: fr ? 'opérations' : 'operations',
    product: fr ? 'produit' : 'product',
    hiring: fr ? 'recrutement' : 'hiring',
    consulting: fr ? 'conseil' : 'consulting',
    career: fr ? 'carrière' : 'career'
  };
  const validInterests = [...new Set(interestTags)].filter((tag) => labels[tag]);
  const interestLine = validInterests.length
    ? (fr ? `Intérêts explicitement nommés : ${validInterests.map((tag) => labels[tag]).join(', ')}.`
      : `Interests you explicitly mentioned: ${validInterests.map((tag) => labels[tag]).join(', ')}.`)
    : (fr ? 'Aucun objectif ou intérêt explicite n’a été consigné pour cette visite.'
      : 'No explicit visitor objective or interest was recorded for this visit.');
  const exclusions = [...excludedProjectIds].flatMap((id) => {
    const projectSteps = sourceWithWorkflows.filter((step) => step.projectId === id);
    const coveredCount = projectSteps.filter((step) => presented.has(step.id)).length;
    if (!projectSteps.length || coveredCount === projectSteps.length) return [];
    const subject = sourceById.get(`project:${id}:what`)?.subject;
    if (!subject) return [];
    return [{ subject, partial: coveredCount > 0 }];
  });
  const exclusionNote = exclusions.length
    ? (fr
      ? `${exclusions.map(({ subject, partial }) => partial
        ? `Sections restantes de ${subject} ignorées à votre demande`
        : `Non présenté à votre demande : ${subject}`).join('; ')}.`
      : `${exclusions.map(({ subject, partial }) => partial
        ? `Remaining sections for ${subject} skipped at your request`
        : `Not covered at your request: ${subject}`).join('; ')}.`)
    : '';
  const coveredTopics = shown.map(({ subject }) => subject).filter(Boolean);
  const recommendations = [
    ...caseStudyIds.filter((id) => !projectIds.includes(id) && !excludedIds.has(id))
      .map((id) => projects.find((project) => project.id === id)).filter(Boolean)
      .map((project) => ({ label: project.title, route: `/projects/${project.id}` })),
    ...projectItems.filter(({ workflowRoute, workflowCovered }) => workflowRoute && !workflowCovered)
      .map(({ title, workflowRoute }) => ({
        label: fr ? `Parcourir le flux : ${title}` : `Explore the workflow: ${title}`,
        route: workflowRoute
      }))
  ];
  const topicLinks = shown.filter(({ projectId, id, navigation }) => !projectId &&
    !id.startsWith('journey:') && navigation?.route)
    .map(({ subject, navigation }) => ({ label: subject, route: navigation.route }));
  const links = [
    ...topicLinks,
    ...chapterItems.map((chapter) => ({ label: chapter.title, route: `/journey/${chapter.id}` })),
    ...projectItems.map(({ title, route }) => ({ label: title, route })),
    ...projectItems.filter(({ workflowRoute, workflowCovered }) => workflowRoute && workflowCovered)
      .map(({ title, workflowRoute }) => ({ label: fr ? `Flux : ${title}` : `Workflow: ${title}`, route: workflowRoute })),
    ...recommendations.map(({ label, route }) => ({ label: fr ? `À explorer — ${label}` : `Explore next — ${label}`, route })),
    { label: fr ? 'Contacter Nour' : 'Contact Nour', route: '/contact' },
    { label: fr ? 'Télécharger le CV' : 'Download résumé', href: 'assets/Nour_Chkair-Resume.pdf', download: 'Nour_Chkair-Resume.pdf' },
    { label: 'LinkedIn', href: LINKEDIN_URL, target: '_blank' }
  ];
  const content = [
    heading,
    interestLine,
    coveredTopics.length
      ? `${fr ? 'Contenu couvert' : 'Content covered'}:\n${coveredTopics.map((topic) => `• ${topic}`).join('\n')}`
      : '',
    experience.length
      ? `${fr ? 'Expérience professionnelle associée aux étapes couvertes' : 'Professional experience associated with covered chapters'}:\n${experience.map((item) => `• ${item}`).join('\n')}`
      : '',
    achievements.length
      ? `${fr ? 'Repères du portfolio associés à cette expérience' : 'Portfolio milestones associated with that experience'}:\n${achievements.map((item) => `• ${item}`).join('\n')}`
      : '',
    projectItems.length
      ? `${fr ? 'Projets explorés' : 'Projects explored'}:\n${projectItems.map(({ title, contribution }) =>
        `• ${title}${contribution ? ` — ${contribution}` : ''}`).join('\n')}`
      : '',
    exclusionNote,
    recommendations.length
      ? `${fr ? 'Recommandations supplémentaires (non couvertes pendant cette visite)' : 'Additional recommendations (not covered in this visit)'}:\n${recommendations.map(({ label }) => `• ${label}`).join('\n')}`
      : (fr ? 'Aucune recommandation de projet supplémentaire n’a été ajoutée.' : 'No additional project recommendation was added.'),
    fr
      ? 'Limites : ce récapitulatif reflète les sections et étapes marquées comme présentées; il ne prouve pas que chaque détail a été prononcé. Les valeurs de projet restent descriptives, sauf indication explicite d’un résultat mesuré sur la page.'
      : 'Limitations: this recap reflects sections and steps marked as presented; it does not prove that every detail was spoken. Project value remains descriptive unless a measured outcome is explicitly stated on its page.',
    fr ? 'Prochaines étapes : contactez Nour ou consultez son CV.' : 'Next steps: contact Nour or review his résumé.'
  ].filter(Boolean).join('\n\n');
  const handoverType = [...interestTags].includes('hiring') ? 'recruitment'
    : [...interestTags].some((tag) => ['consulting', 'business systems', 'operations'].includes(tag)) ? 'consulting' : 'general';
  const handoverSummary = content.split('\n\n')
    .filter((block, index) => index > 0 && !/^(?:Limitations|Limites|Next steps|Prochaines étapes)/.test(block))
    .slice(0, 5).join('\n\n').slice(0, 1100);
  return { content, links, locale, handoverType, handoverSummary };
}
