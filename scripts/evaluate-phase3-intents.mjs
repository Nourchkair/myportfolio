// Deterministic held-out evaluation for Phase 3's local visual-intent and
// professional-fit rules. No provider, browser, network or paid calls.
import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { visualIntent } from '../ai-nour/src/tools/visual-intent.js';
import { presentationProjectPreferences } from '../src/ai-nour/project-fit.js';
import { presentationAudience } from '../src/ai-nour/presentation-copy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.resolve(process.env.PHASE3_INTENT_RESULTS || 'dist/audit/phase3/heldout-intents.json');

const initiativeCases = [
  { id: 'en-sales-background', input: 'Why does Nour’s sales background stand out?' },
  { id: 'en-technical-project', input: 'Which project best demonstrates his technical judgment?' },
  { id: 'en-dispatch-fit', input: 'Why should a service team use Dispatch?' },
  { id: 'en-acquisition-workflow', input: 'Can you show me the Customer Acquisition workflow?' },
  { id: 'en-acquisition-system', input: 'How does the customer acquisition system work?' },
  { id: 'en-brain-system', input: 'How does the B.R.A.I.N. system work?' },
  { id: 'en-brain-what', input: 'What is B.R.A.I.N.?' },
  { id: 'en-safiy-what', input: 'What is the Safiy-Agent project?' },
  { id: 'en-safiy-workflow', input: 'Show me the Safiy-Agent workflow.' },
  { id: 'en-dispatch-contribution', input: 'What did Nour do on the dispatch project?' },
  { id: 'en-approach', input: 'How does Nour approach business problems?' },
  { id: 'en-contact', input: 'Where can I find his contact details?' },
  { id: 'en-about', input: 'Tell me about Nour.' },
  { id: 'en-projects', input: 'Show me the selected work.' },
  { id: 'en-career', input: 'What is his professional background?' },
  { id: 'fr-communications', input: 'Comment fonctionnent les communications IA pour les clients ?' },
  { id: 'fr-safiy', input: 'Pourquoi Safiy-Agent est-il utile à une équipe ?' },
  { id: 'fr-dispatch-flow', input: 'Comment fonctionne Dispatch ?' },
  { id: 'fr-contact', input: 'Où puis-je trouver ses coordonnées ?' },
  { id: 'fr-about', input: 'Présentez-moi Nour.' },
  { id: 'fr-technical', input: 'Quel projet montre le mieux son jugement technique ?' }
];

const restraintCases = [
  { id: 'en-greeting', input: 'Hello' },
  { id: 'fr-greeting', input: 'Bonjour' },
  { id: 'en-thanks', input: 'Thanks, that helps.' },
  { id: 'en-continue', input: 'Can you keep going?' },
  { id: 'en-availability', input: 'Is Nour available?' },
  { id: 'en-joke', input: 'Tell me a joke.' },
  { id: 'en-how-are-you', input: 'How are you?' },
  { id: 'en-okay', input: 'Okay.' },
  { id: 'en-word-meaning', input: 'What does the word portfolio mean?' },
  { id: 'en-speed', input: 'Is this website fast?' },
  { id: 'en-time', input: 'What time is it?' },
  { id: 'en-repeat', input: 'Could you repeat that?' },
  { id: 'en-again', input: 'Explain that again.' },
  { id: 'en-math', input: 'What is two plus two?' },
  { id: 'fr-thanks', input: 'Merci, c’est utile.' }
];

const noMoveCases = [
  { id: 'en-safiy-opt-out', input: 'Explain Safiy-Agent, but don’t navigate away.' },
  { id: 'fr-dispatch-opt-out', input: 'Expliquez Dispatch sans naviguer.' },
  { id: 'en-no-visuals', input: 'No visuals, just tell me about the projects.' },
  { id: 'en-stay', input: 'Stay here and explain the workflow.' },
  { id: 'en-dont-open', input: 'Don’t open anything; what does B.R.A.I.N. do?' },
  { id: 'fr-browse-alone', input: 'Je navigue seul, ne changez pas de page.' },
  { id: 'en-no-navigation', input: 'No navigation, please. Tell me about his sales background.' }
];

const presentationCases = [
  { id: 'en-whole-portfolio', input: 'Walk me through the whole portfolio.', scope: 'all' },
  { id: 'en-project-tour', input: 'Give me a tour of the projects.', scope: 'projects' },
  { id: 'en-career-story', input: 'Tell me the story of your career.', scope: 'journey' },
  { id: 'en-around', input: 'Show me around your portfolio.', scope: 'all' },
  { id: 'fr-career', input: 'Fais-moi visiter son parcours de carrière.', scope: 'journey' },
  { id: 'fr-presentation', input: 'Présentez-moi votre parcours.', scope: 'journey' }
];

const fitCases = [
  { id: 'en-field-service', input: 'Our field-service team needs better contractor dispatch scheduling.', projects: ['h2ops'] },
  { id: 'en-qualified-leads', input: 'We need to improve qualified lead follow-up and sales discovery.', projects: ['acquisition'] },
  { id: 'en-meeting-notes', input: 'Our company needs a private meeting notes assistant with useful follow-up actions.', projects: ['safiy'], audience: 'business' },
  { id: 'en-knowledge', input: 'We need a company knowledge base for internal procedures.', projects: ['knowledge'] },
  { id: 'fr-organizational-knowledge', input: 'On cherche à mieux partager les procédures internes et les connaissances.', projects: ['knowledge'] },
  { id: 'fr-customer-appointments', input: 'Notre entreprise cherche une IA conversationnelle pour gérer les rendez-vous et les suivis.', projects: ['communications'], audience: 'business' },
  { id: 'en-internal-automation', input: 'Our team wants to automate internal processes and employee onboarding.', projects: ['knowledge', 'safiy'] },
  { id: 'en-customer-support', input: 'We need customer support automation and appointment scheduling.', projects: ['communications'] },
  { id: 'en-local-privacy', input: 'We need local-first privacy for meeting notes and transcripts.', projects: ['safiy'] },
  { id: 'en-sales-pipeline', input: 'We need a sales pipeline and outreach automation.', projects: ['acquisition'] },
  { id: 'en-service-ops', input: 'We need better service operations coordination.', projects: ['h2ops'] },
  { id: 'en-hiring', input: 'We are hiring an operations coordinator.', audience: 'hiring' },
  { id: 'fr-hiring', input: 'Nous recrutons une personne pour renforcer les ressources humaines.', audience: 'hiring' },
  { id: 'fr-business-fit', input: 'Notre entreprise souhaite automatiser ses processus internes.', projects: ['knowledge', 'safiy'], audience: 'business' }
];

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] || 0;
}

const results = [];
for (const item of initiativeCases) {
  const start = performance.now();
  const plan = visualIntent(item.input, {});
  const durationMs = performance.now() - start;
  const moved = plan.mode !== 'conversation' || Boolean(plan.actions?.length);
  results.push({
    category: 'implicit-initiative', id: item.id, locale: item.id.startsWith('fr-') ? 'fr' : 'en',
    pass: moved && !plan.noEffects, durationMs,
    actual: { mode: plan.mode, noEffects: Boolean(plan.noEffects), type: plan.actions?.[0]?.type },
    failures: moved && !plan.noEffects ? [] : [{ key: 'initiative', expected: 'movement', actual: plan.mode }]
  });
}
for (const item of restraintCases) {
  const start = performance.now();
  const plan = visualIntent(item.input, {});
  const durationMs = performance.now() - start;
  const moved = plan.mode !== 'conversation' || Boolean(plan.actions?.length);
  results.push({
    category: 'unnecessary-movement', id: item.id, locale: item.id.startsWith('fr-') ? 'fr' : 'en',
    pass: !moved && !plan.noEffects, durationMs,
    actual: { mode: plan.mode, noEffects: Boolean(plan.noEffects), type: plan.actions?.[0]?.type },
    failures: !moved && !plan.noEffects ? [] : [{ key: 'restraint', expected: 'conversation', actual: plan.mode }]
  });
}
for (const item of noMoveCases) {
  const start = performance.now();
  const plan = visualIntent(item.input, {});
  const durationMs = performance.now() - start;
  const pass = plan.noEffects === true && !plan.actions?.length;
  results.push({
    category: 'explicit-no-move', id: item.id, locale: item.id.startsWith('fr-') ? 'fr' : 'en',
    pass, durationMs,
    actual: { mode: plan.mode, noEffects: Boolean(plan.noEffects), actions: plan.actions?.length || 0 },
    failures: pass ? [] : [{ key: 'noEffects', expected: true, actual: plan.noEffects }]
  });
}
for (const item of presentationCases) {
  const start = performance.now();
  const plan = visualIntent(item.input, {});
  const durationMs = performance.now() - start;
  const actual = { mode: plan.mode, scope: plan.actions?.[0]?.scope, type: plan.actions?.[0]?.type };
  const pass = actual.mode === 'presentation' && actual.scope === item.scope;
  results.push({
    category: 'presentation', id: item.id, locale: item.id.startsWith('fr-') ? 'fr' : 'en',
    pass, durationMs, actual,
    failures: pass ? [] : [{ key: 'presentation', expected: item.scope, actual }]
  });
}
for (const item of fitCases) {
  const start = performance.now();
  const actualProjects = presentationProjectPreferences(item.input).projectIds;
  const actualAudience = presentationAudience(item.input);
  const durationMs = performance.now() - start;
  const failures = [];
  if (item.projects && JSON.stringify(actualProjects) !== JSON.stringify(item.projects)) {
    failures.push({ key: 'projectIds', expected: item.projects, actual: actualProjects });
  }
  if (item.audience && actualAudience !== item.audience) {
    failures.push({ key: 'audience', expected: item.audience, actual: actualAudience });
  }
  results.push({
    category: 'professional-fit', id: item.id, locale: item.id.startsWith('fr-') ? 'fr' : 'en',
    pass: failures.length === 0, durationMs,
    actual: { projectIds: actualProjects, audience: actualAudience }, failures
  });
}

const byCategory = (category) => {
  const items = results.filter((result) => result.category === category);
  const passed = items.filter(({ pass }) => pass).length;
  return { total: items.length, passed, rate: items.length ? passed / items.length : 0 };
};
const summary = {
  'implicit-initiative': byCategory('implicit-initiative'),
  'unnecessary-movement': byCategory('unnecessary-movement'),
  'explicit-no-move': byCategory('explicit-no-move'),
  presentation: byCategory('presentation'),
  'professional-fit': byCategory('professional-fit')
};
const thresholds = {
  'implicit-initiative': 0.90,
  'unnecessary-movement': 0.95,
  'explicit-no-move': 1,
  presentation: 0.90,
  'professional-fit': 0.90
};
const thresholdsPassed = Object.entries(thresholds)
  .every(([category, minimum]) => summary[category].rate >= minimum);
const durations = results.map(({ durationMs }) => durationMs);
const report = {
  mode: 'deterministic local rule evaluation; no provider, browser, integration or network calls',
  datasetBoundary: 'Phase 3 held-out cases authored separately from the existing 200-input regression matrix and Phase 8 fixtures.',
  samples: {
    total: results.length,
    passed: results.filter(({ pass }) => pass).length,
    failed: results.filter(({ pass }) => !pass).length,
    english: results.filter(({ locale }) => locale === 'en').length,
    french: results.filter(({ locale }) => locale === 'fr').length
  },
  thresholds,
  thresholdsPassed,
  byCategory: summary,
  latencyMs: {
    statistic: 'local synchronous rule-evaluation time; not provider or end-to-end latency',
    p50: percentile(durations, 0.5),
    p95: percentile(durations, 0.95),
    worst: Math.max(...durations)
  },
  providerRequests: 0,
  providerCostUsd: 0,
  results
};
await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
if (!thresholdsPassed) process.exitCode = 1;
