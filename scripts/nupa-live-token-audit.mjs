import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
function arg(name, fallback = '') {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const root = resolve(arg('root', process.cwd()));
const label = arg('label', 'current');
const updatesPerMinute = Number(arg('updates-per-minute', '30'));
const measuredTpm = Number(arg('measured-tpm', '0'));
const outPath = arg('out', '');

async function load(relative) {
  return import(pathToFileURL(resolve(root, relative)).href);
}

const [{ DEFAULT_PERSONA }, { buildGroundingContext }, { buildSystemPrompt }, { getToolDeclarations }, { normalizePortfolioContext, contextInstruction }] = await Promise.all([
  load('ai-nour/src/controls/flags.js'),
  load('ai-nour/src/knowledge/grounding.js'),
  load('ai-nour/src/sessions/manager.js'),
  load('ai-nour/src/tools/registry.js'),
  load('ai-nour/src/knowledge/context.js')
]);

let buildContextDelta = null;
try {
  ({ buildContextDelta } = await load('src/ai-nour/context-delta.js'));
} catch {
  // The baseline commit predates the compact context delta.
}

const portfolioContext = normalizePortfolioContext({
  section: 'projects',
  route: '/projects/communications/flow/voice',
  projectId: 'communications',
  projectView: 'flow',
  nodeId: 'voice',
  view: 'project',
  navigationSource: 'visitor',
  revision: 12,
  targets: [
    {
      id: 'flow-node:communications:voice',
      kind: 'flow-node',
      label: 'AI voice agent',
      description: 'Enable customers to interact with an AI-powered voice receptionist capable of understanding inquiries and supporting routine customer interactions, including appointment-related requests.',
      actions: ['highlight', 'spotlight', 'point', 'trace', 'zoom', 'compare'],
      relationships: ['flow:communications'],
      knowledgeRef: 'project:communications:flow:voice',
      visible: true
    },
    {
      id: 'flow-node:communications:sms',
      kind: 'flow-node',
      label: 'AI SMS agent',
      description: 'Use conversational AI to interpret customer messages, provide relevant responses and continue interactions through SMS.',
      actions: ['highlight', 'spotlight', 'point', 'trace', 'zoom', 'compare'],
      relationships: ['flow:communications'],
      knowledgeRef: 'project:communications:flow:sms',
      visible: true
    }
  ],
  interaction: {
    selection: null,
    hover: { targetId: 'flow-node:communications:voice', label: 'AI voice agent', at: Date.now() },
    focus: null,
    click: null,
    scroll: null,
    recent: [{ type: 'hover', targetId: 'flow-node:communications:voice', label: 'AI voice agent', at: Date.now() }]
  },
  presentation: { active: false, projectId: 'communications', nodeId: 'voice', paused: false, stepIndex: 3, totalSteps: 9, label: 'Communications' }
});

const grounding = buildGroundingContext({ query: 'How does the voice agent work?', portfolioContext, mode: 'live' });
const systemInstruction = buildSystemPrompt({
  persona: DEFAULT_PERSONA,
  context: grounding.text,
  brief: 'Visitor: Tell me about the communications project.\nNupa: It combines voice and SMS agents with scheduling and CRM.',
  locale: 'en',
  mode: 'live',
  portfolioContext: contextInstruction(portfolioContext),
  visitor: { primaryType: 'business_owner', depth: 'detailed' }
});
const tools = getToolDeclarations({ exclude: ['presentProjectStep'], compact: true });
const toolJson = JSON.stringify(tools);
const approxTokens = (chars) => Math.ceil(chars / 4);

const compact = buildContextDelta
  ? buildContextDelta({
      section: 'projects',
      route: '/projects/communications/flow/voice',
      project: { id: 'communications', title: 'AI Customer Communications', view: 'flow', nodeId: 'voice', nodeTitle: 'AI voice agent' },
      presentation: { active: false, stepIndex: 3, totalSteps: 9, nodeId: 'voice' },
      interaction: portfolioContext.interaction,
      navigationSource: 'visitor'
    })
  : null;

const oldContextChars = systemInstruction.length + contextInstruction(portfolioContext).length + 700;
const newContextChars = compact?.text?.length || 0;
const summary = {
  label,
  root,
  generatedAt: new Date().toISOString(),
  model: 'gemini-3.8-live',
  voice: 'Sadachbia',
  assumptions: {
    charsPerToken: 4,
    audioInputTokensPerSecond: 25,
    contextUpdatesPerMinute: updatesPerMinute
  },
  initial: {
    systemChars: systemInstruction.length,
    groundingChars: grounding.text.length,
    toolChars: toolJson.length,
    systemTokens: approxTokens(systemInstruction.length),
    toolTokens: approxTokens(toolJson.length),
    totalTokens: approxTokens(systemInstruction.length + toolJson.length)
  },
  contextUpdate: {
    oldChars: oldContextChars,
    oldTokens: approxTokens(oldContextChars),
    newChars: newContextChars,
    newTokens: approxTokens(newContextChars),
    reductionPercent: oldContextChars ? Math.round((1 - newContextChars / oldContextChars) * 1000) / 10 : 0,
    oldTpmAtNUpdates: approxTokens(oldContextChars) * updatesPerMinute,
    newTpmAtNUpdates: approxTokens(newContextChars) * updatesPerMinute
  },
  compression: {
    configuredByCurrentCode: Boolean(process.env.LIVE_CONTEXT_TRIGGER_TOKENS || root === process.cwd()),
    triggerTokens: Number(process.env.LIVE_CONTEXT_TRIGGER_TOKENS || 32000),
    targetTokens: Number(process.env.LIVE_CONTEXT_TARGET_TOKENS || 16000)
  },
  measuredProviderSession: measuredTpm ? {
    conservativePeakInputTpm: measuredTpm,
    headroomBelowTier1: 150000 - measuredTpm,
    headroomPercent: Math.round((1 - measuredTpm / 150000) * 1000) / 10
  } : null
};

console.log(JSON.stringify(summary, null, 2));
if (outPath) writeFileSync(resolve(outPath), `${JSON.stringify(summary, null, 2)}\n`);
