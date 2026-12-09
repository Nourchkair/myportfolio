// Deterministic held-out evaluation of the local visual-intent and project-fit rules.
// This is not an LLM/provider evaluation and does not make network requests.
import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { visualIntent } from '../ai-nour/src/tools/visual-intent.js';
import { presentationProjectPreferences } from '../src/ai-nour/project-fit.js';
import { presentationAudience } from '../src/ai-nour/presentation-copy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.resolve(process.env.PHASE8_INTENT_RESULTS || 'dist/audit/phase8/heldout-intents.json');
const visualCases = [
  {
    id: 'en-sales-background',
    input: 'Could you tell me why Nour’s sales background stands out?',
    context: {},
    expected: { mode: 'navigation', type: 'openJourneyChapter', chapterId: 'sales' }
  },
  {
    id: 'en-technical-project',
    input: 'Which project best demonstrates his technical judgment?',
    context: {},
    expected: { mode: 'navigation', type: 'openProject', projectId: 'knowledge' }
  },
  {
    id: 'en-dispatch-fit',
    input: 'Why should Nour’s team use Dispatch?',
    context: {},
    expected: { mode: 'navigation', type: 'openProject', projectId: 'h2ops' }
  },
  {
    id: 'en-compare-projects',
    input: 'Could you compare B.R.A.I.N. and Safiy-Agent for a team?',
    context: { targets: [
      { id: 'project-card:knowledge', visible: true },
      { id: 'project-card:safiy', visible: true }
    ] },
    expected: { mode: 'emphasis', type: 'compareElements' }
  },
  {
    id: 'en-opt-out',
    input: 'Explain Safiy-Agent, but don’t navigate away.',
    context: {},
    expected: { mode: 'conversation', noEffects: true }
  },
  {
    id: 'fr-career-tour',
    input: 'Fais-moi visiter son parcours de carrière.',
    context: {},
    expected: { mode: 'presentation', type: 'presentationTourStart', scope: 'journey' }
  },
  {
    id: 'fr-customer-communications',
    input: 'Comment fonctionnent les communications IA pour les clients ?',
    context: {},
    expected: { mode: 'navigation', type: 'openProjectFlow', projectId: 'communications' }
  },
  {
    id: 'fr-safiy-fit',
    input: 'Pourquoi Safiy-Agent est-il utile à une équipe ?',
    context: {},
    expected: { mode: 'navigation', type: 'openProject', projectId: 'safiy' }
  },
  {
    id: 'fr-contact',
    input: 'Où puis-je trouver ses coordonnées ?',
    context: {},
    expected: { mode: 'navigation', type: 'navigate', section: 'contact' }
  },
  {
    id: 'fr-opt-out',
    input: 'Expliquez Dispatch sans naviguer.',
    context: {},
    expected: { mode: 'conversation', noEffects: true }
  }
];

const fitCases = [
  {
    id: 'en-field-service',
    input: 'Our field-service team needs better contractor dispatch scheduling.',
    expectedProjects: ['h2ops']
  },
  {
    id: 'en-qualified-leads',
    input: 'We need to improve qualified lead follow-up and sales discovery.',
    expectedProjects: ['acquisition']
  },
  {
    id: 'en-meeting-notes',
    input: 'Our company needs a private meeting notes assistant with useful follow-up actions.',
    expectedProjects: ['safiy'],
    expectedAudience: 'business'
  },
  {
    id: 'en-hiring',
    input: 'We are hiring an operations coordinator.',
    expectedAudience: 'hiring'
  },
  {
    id: 'fr-organizational-knowledge',
    input: 'On cherche à mieux partager les procédures internes et les connaissances.',
    expectedProjects: ['knowledge']
  },
  {
    id: 'fr-customer-appointments',
    input: 'Notre entreprise cherche une IA conversationnelle pour gérer les rendez-vous et les suivis.',
    expectedProjects: ['communications'],
    expectedAudience: 'business'
  },
  {
    id: 'fr-hiring',
    input: 'Nous recrutons une personne pour renforcer les ressources humaines.',
    expectedAudience: 'hiring'
  },
  {
    id: 'fr-business-fit',
    input: 'Notre entreprise souhaite automatiser ses processus internes.',
    expectedAudience: 'business',
    expectedProjects: ['knowledge', 'safiy']
  }
];

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] || 0;
}

const results = [];
for (const item of visualCases) {
  const start = performance.now();
  const plan = visualIntent(item.input, item.context);
  const durationMs = performance.now() - start;
  const actual = {
    mode: plan.mode,
    noEffects: Boolean(plan.noEffects),
    type: plan.actions?.[0]?.type,
    section: plan.actions?.[0]?.section,
    projectId: plan.actions?.[0]?.projectId,
    chapterId: plan.actions?.[0]?.chapterId,
    scope: plan.actions?.[0]?.scope
  };
  const failures = Object.entries(item.expected)
    .filter(([key, value]) => actual[key] !== value)
    .map(([key, expected]) => ({ key, expected, actual: actual[key] }));
  results.push({ category: 'visual', id: item.id, locale: item.id.startsWith('fr-') ? 'fr' : 'en',
    pass: failures.length === 0, durationMs, actual, failures });
}

for (const item of fitCases) {
  const start = performance.now();
  const actualProjects = presentationProjectPreferences(item.input).projectIds;
  const actualAudience = presentationAudience(item.input);
  const durationMs = performance.now() - start;
  const failures = [];
  if (item.expectedProjects && JSON.stringify(actualProjects) !== JSON.stringify(item.expectedProjects)) {
    failures.push({ key: 'projectIds', expected: item.expectedProjects, actual: actualProjects });
  }
  if (item.expectedAudience && actualAudience !== item.expectedAudience) {
    failures.push({ key: 'audience', expected: item.expectedAudience, actual: actualAudience });
  }
  results.push({ category: 'professional-fit', id: item.id, locale: item.id.startsWith('fr-') ? 'fr' : 'en',
    pass: failures.length === 0, durationMs,
    actual: { projectIds: actualProjects, audience: actualAudience }, failures });
}

const durations = results.map(({ durationMs }) => durationMs);
const report = {
  mode: 'deterministic local rule evaluation; no provider, browser, integration, or network calls',
  datasetBoundary: 'New Phase 8 held-out cases; existing 200-input regression matrix and retrieval fixtures were not modified.',
  samples: {
    visual: visualCases.length,
    professionalFit: fitCases.length,
    english: results.filter(({ locale }) => locale === 'en').length,
    french: results.filter(({ locale }) => locale === 'fr').length,
    passed: results.filter(({ pass }) => pass).length,
    failed: results.filter(({ pass }) => !pass).length
  },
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
if (report.samples.failed) process.exitCode = 1;
