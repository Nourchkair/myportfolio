import { getEntities } from '../knowledge/retrieval.js';
import {
  currentView,
  dossierText,
  flowStep,
  journeyChapter,
  normalizeOverrides,
  projectDossier,
  searchPortfolio
} from '../knowledge/grounding.js';

const entities = getEntities();
const projectById = new Map(entities.projects.map((project) => [project.id, project]));
const chapterById = new Map(entities.chapters.map((chapter) => [chapter.id, chapter]));

export const SECTION_ROUTES = {
  home: '/',
  me: '/me',
  brain: '/me/brain',
  journey: '/journey',
  projects: '/projects',
  contact: '/contact'
};

const KNOWLEDGE_TOOLS = new Set([
  'searchPortfolio',
  'getProjectDossier',
  'getProjectStep',
  'getJourneyChapter',
  'getCurrentView',
  'getVisibleElements',
  'getElementDetails'
]);

const TARGET_ACTIONS = new Set(['navigate', 'scroll', 'highlight', 'spotlight', 'hover', 'expand', 'collapse', 'point', 'trace', 'zoom', 'compare']);
const TARGET_ID_RE = /^(?:(?:journey|contact|about)|(?:(?:section|main-card|brain-panel|project-card|project|project-hero|project-overview|project-contribution|project-text|project-tag|flow|flow-node|flow-link|journey-chapter|journey-tab|journey-text|journey-chip|control):[a-zA-Z0-9_:>.-]+))$/;
const CONTROL_IDS = new Set();
const TARGET_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;
const OVERVIEW_VIEWS = new Set(['what', 'challenges', 'value']);


const presentationDefinitions = [
  {
    name: 'getVisibleElements',
    description: 'Return the approved presentation targets currently visible in the portfolio, with stable ids, labels, descriptions and available actions. Use before visual actions and when the visitor refers to "this", "that" or a visible element. If a requested card or project is not visible, use the documented target-id pattern and navigate to it.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'getElementDetails',
    description: 'Return the semantic details, actions and relationships for one approved presentation target id.',
    parameters: {
      type: 'OBJECT',
      properties: { targetId: { type: 'STRING', description: 'Stable target id returned by getVisibleElements.' } },
      required: ['targetId']
    }
  },
  {
    name: 'navigateToElement',
    description: 'Bring an approved presentation target into view using the portfolio’s real navigation, then scroll to it. Use when an element is not currently visible. Target id examples: project-card:acquisition, project-overview:acquisition:what, flow-node:acquisition:demo, journey-chapter:education.',
    parameters: {
      type: 'OBJECT',
      properties: { targetId: { type: 'STRING', description: 'Approved target id.' } },
      required: ['targetId']
    }
  },
  {
    name: 'highlightElement',
    description: 'Highlight one or more approved elements with an outline, glow or emphasis animation. Supports simultaneous or sequential highlighting. Use during contextual explanations and presentations; keep the group focused. Target id examples: project-card:acquisition, project-card:acquisition:tag:0, project-overview:acquisition:what, flow-node:acquisition:demo, flow-link:acquisition:demo->outreach, journey-tab:education.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetId: { type: 'STRING', description: 'One approved target id.' },
        targetIds: { type: 'ARRAY', items: { type: 'STRING' }, description: 'One to eight approved target ids.' },
        style: { type: 'STRING', enum: ['outline', 'glow', 'emphasis'], description: 'Visual treatment.' },
        sequence: { type: 'BOOLEAN', description: 'Highlight the targets one at a time.' },
        stepMs: { type: 'INTEGER', description: 'Sequential highlight interval, 300-3000ms.' },
        quote: { type: 'STRING', description: 'Optional exact sentence or phrase inside the first target to highlight in place of the whole element.' }
      }
    }
  },
  {
    name: 'spotlightElement',
    description: 'Temporarily dim the surrounding portfolio and spotlight one approved panel, node or section. Use for panel explanations, then pair with highlightElement and a quote for the specific sentence being discussed.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetId: { type: 'STRING' },
        dim: { type: 'NUMBER', description: 'Optional dim strength, 0.2-0.8.' }
      },
      required: ['targetId']
    }
  },
  {
    name: 'hoverElement',
    description: 'Reveal an existing hover or tooltip state on an approved element, such as a workflow node, project card or journey tab.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetId: { type: 'STRING' },
        showTooltip: { type: 'BOOLEAN', description: 'Show the element’s existing or semantic tooltip.' }
      },
      required: ['targetId']
    }
  },
  {
    name: 'expandElement',
    description: 'Open the real expanded state for an approved element: open a project, select a journey chapter, or reveal a workflow node’s detail.',
    parameters: {
      type: 'OBJECT',
      properties: { targetId: { type: 'STRING' } },
      required: ['targetId']
    }
  },
  {
    name: 'collapseElement',
    description: 'Collapse the real expanded state for an approved workflow or tooltip.',
    parameters: {
      type: 'OBJECT',
      properties: { targetId: { type: 'STRING' } },
      required: ['targetId']
    }
  },
  {
    name: 'pointToElement',
    description: 'Move the virtual AI cursor to an approved element and point at it without necessarily highlighting it.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetId: { type: 'STRING' },
        label: { type: 'STRING', description: 'Optional short cursor label.' }
      },
      required: ['targetId']
    }
  },
  {
    name: 'traceConnection',
    description: 'Trace one verified connection between two workflow nodes, with a directional animation. The connection must exist in the verified project flow.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectId: { type: 'STRING', enum: entities.projects.map((project) => project.id) },
        from: { type: 'STRING', description: 'Source workflow node id.' },
        to: { type: 'STRING', description: 'Destination workflow node id.' }
      },
      required: ['projectId', 'from', 'to']
    }
  },
  {
    name: 'traceWorkflow',
    description: 'Trace a verified project workflow: all nodes, the main sequence, a branch, or selected nodes. Use for end-to-end process explanations and alternative paths. Never invent a connection.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectId: { type: 'STRING', enum: entities.projects.map((project) => project.id) },
        mode: { type: 'STRING', enum: ['all', 'sequence', 'branch'], description: 'Workflow scope.' },
        nodeIds: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Optional verified node ids to focus.' }
      },
      required: ['projectId']
    }
  },
  {
    name: 'scrollToElement',
    description: 'Scroll an approved element into the viewport without navigating to another section.',
    parameters: {
      type: 'OBJECT',
      properties: { targetId: { type: 'STRING' } },
      required: ['targetId']
    }
  },
  {
    name: 'zoomToElement',
    description: 'Zoom into an approved workflow node, connection or flow section. Use only for a complex workflow target, not for whole-page or browser zoom.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetId: { type: 'STRING' },
        scale: { type: 'NUMBER', description: 'Zoom scale, 1.1-2.0.' }
      },
      required: ['targetId']
    }
  },
  {
    name: 'resetZoom',
    description: 'Return a zoomed workflow to its complete overview.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'compareElements',
    description: 'Highlight two approved elements simultaneously and draw a connector between them. Use for comparisons, relationships, challenge/solution pairs and dependencies.',
    parameters: {
      type: 'OBJECT',
      properties: {
        targetIds: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Exactly two approved target ids.' },
        label: { type: 'STRING', description: 'Optional short comparison label.' }
      },
      required: ['targetIds']
    }
  },
  {
    name: 'clearVisualEffects',
    description: 'Clear highlights, spotlight, virtual cursor, tooltips, connectors and zoom without ending a presentation.',
    parameters: { type: 'OBJECT', properties: {} }
  }
];

const inquiryDraftProperties = {
  fullName: { type: 'STRING', description: 'Name explicitly provided by the visitor; show it for first-party visual review.' },
  email: { type: 'STRING', description: 'Email explicitly provided by the visitor; do not guess or silently correct it.' },
  organization: { type: 'STRING', description: 'Organization explicitly provided by the visitor.' },
  summary: { type: 'STRING', description: 'Reason for contacting Nour, using only details explicitly provided by the visitor.' },
  inquiryType: { type: 'STRING', enum: ['general', 'consulting', 'recruitment', 'partnership', 'media', 'other'] }
};

const bookingDraftProperties = {
  fullName: inquiryDraftProperties.fullName,
  email: inquiryDraftProperties.email,
  organization: inquiryDraftProperties.organization
};

const bookingFieldProperties = {
  field: {
    type: 'STRING',
    enum: ['fullName', 'email', 'organization'],
    description: 'The single booking field currently visible in the first-party form.'
  },
  value: {
    type: 'STRING',
    description: 'The value the visitor just provided for that visible field. Do not guess or repair it.'
  }
};

const definitions = [
  {
    name: 'openSection',
    description: 'Open a top-level portfolio section. Use when the visitor asks to see the home page, about page, journey, projects, or contact page.',
    parameters: {
      type: 'OBJECT',
      properties: {
        section: { type: 'STRING', enum: Object.keys(SECTION_ROUTES), description: 'Portfolio section to open.' }
      },
      required: ['section']
    }
  },
  {
    name: 'openProject',
    description: 'Open a public portfolio project case study by id.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectId: { type: 'STRING', enum: entities.projects.map((project) => project.id), description: 'Public project id.' }
      },
      required: ['projectId']
    }
  },
  {
    name: 'openProjectFlow',
    description: 'Open a project process flow, optionally selecting one step.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectId: { type: 'STRING', enum: entities.projects.map((project) => project.id) },
        nodeId: { type: 'STRING', description: 'Optional flow node id for that project.' }
      },
      required: ['projectId']
    }
  },
  {
    name: 'openJourneyChapter',
    description: 'Open a chapter of Nour’s career journey.',
    parameters: {
      type: 'OBJECT',
      properties: {
        chapterId: { type: 'STRING', enum: entities.chapters.map((chapter) => chapter.id) }
      },
      required: ['chapterId']
    }
  },
  {
    name: 'openContact',
    description: 'Open the portfolio contact panel. Use only when the visitor wants contact information or is ready to discuss next steps.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'presentProject',
    description: 'Start an interruptible guided presentation: opens a project, returns its verified dossier, and optionally opens its process flow. Use when the visitor asks for a tour, a presentation, or asks you to choose a project. Do not tell the visitor how to use the menu instead.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectId: { type: 'STRING', enum: entities.projects.map((project) => project.id) },
        includeFlow: { type: 'BOOLEAN', description: 'Continue into the project process flow after opening the case study.' },
        startNodeId: { type: 'STRING', description: 'Optional flow node to open first.' }
      },
      required: ['projectId']
    }
  },
  {
    name: 'presentPortfolio',
    description: 'Start a guided, interruptible tour across Nour’s Me and About profile, My Brain, My Journey, Selected Work and the five published project cases. Use when a visitor asks for an overview, a guided tour, or to walk through the portfolio. The interface manages ordered sections and segment visuals; do not navigate independently or call this repeatedly.',
    parameters: {
      type: 'OBJECT',
      properties: { scope: { type: 'STRING', enum: ['all', 'me', 'brain', 'journey', 'projects'], description: 'Use all for a portfolio-wide tour, or the one section the visitor specifically asked to explore.' } }
    }
  },
  {
    name: 'presentProjectStep',
    description: 'Move to a specific project process step during an active presentation and return its verified content. Use after explaining the previous step or when the visitor asks to skip or go deeper.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectId: { type: 'STRING', enum: entities.projects.map((project) => project.id) },
        nodeId: { type: 'STRING', description: 'Flow node id to present.' }
      },
      required: ['projectId', 'nodeId']
    }
  },
  {
    name: 'pausePresentation',
    description: 'Pause the active guided presentation without changing the current page.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'resumePresentation',
    description: 'Resume the active guided presentation from the current page.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'endPresentation',
    description: 'End the active guided presentation without changing the current page. Only call this after the final workflow step has been presented; for a nine-node workflow that is STEP 9/9.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'searchPortfolio',
    description: 'Search verified public portfolio knowledge. Use for factual checks about Nour, projects, career, education, skills and claims, and before making detailed project claims. Do not use it for general world knowledge.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'Search query.' },
        limit: { type: 'INTEGER', description: 'Maximum results, 1-8.' }
      },
      required: ['query']
    }
  },
  {
    name: 'getProjectDossier',
    description: 'Return the complete verified dossier for one project: problem, system, Nour’s contribution, scope, process flow and related journey. Use before presenting or answering detailed project questions.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectId: { type: 'STRING', enum: entities.projects.map((project) => project.id) }
      },
      required: ['projectId']
    }
  },
  {
    name: 'getProjectStep',
    description: 'Return verified detail for one project process step, its neighbours and its place in the flow. Use when explaining a step or after navigation.',
    parameters: {
      type: 'OBJECT',
      properties: {
        projectId: { type: 'STRING', enum: entities.projects.map((project) => project.id) },
        nodeId: { type: 'STRING', description: 'Flow node id.' }
      },
      required: ['projectId', 'nodeId']
    }
  },
  {
    name: 'getJourneyChapter',
    description: 'Return verified career journey details for one chapter, including roles and milestones.',
    parameters: {
      type: 'OBJECT',
      properties: {
        chapterId: { type: 'STRING', enum: entities.chapters.map((chapter) => chapter.id) }
      },
      required: ['chapterId']
    }
  },
  {
    name: 'getCurrentView',
    description: 'Return the visitor’s current section, project, flow step or journey chapter and the verified content for that view. Use for "what is this?", "explain this step" and "how does this work?"',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'offerInquiryWorkflow',
    description: 'Open or update the first-party inquiry review workflow only when the visitor clearly wants to contact Nour about a professional opportunity, consulting, collaboration, or project. Do not call for ordinary portfolio questions. Include only details the visitor explicitly provided; these are untrusted draft values for visual correction and review. This does not save or send anything.',
    parameters: { type: 'OBJECT', properties: inquiryDraftProperties }
  },
  {
    name: 'offerBookingWorkflow',
    description: 'Open the first-party booking workflow only when the visitor clearly asks to meet, schedule, or book time with Nour. Include only contact details explicitly provided by the visitor for visual correction. This only opens an editable form; it does not reserve a slot or create an event.',
    parameters: { type: 'OBJECT', properties: bookingDraftProperties }
  },
  {
    name: 'updateBookingField',
    description: 'Update only the single contact field currently shown in an open first-party booking form. Use one field at a time after the visitor answers the visible question. Never use this to submit, confirm, choose a time, or update a field the visitor is not currently shown.',
    parameters: { type: 'OBJECT', properties: bookingFieldProperties, required: ['field', 'value'] }
  },
  {
    name: 'offerAppointmentManagement',
    description: 'Open the first-party appointment list only when the visitor clearly asks to review, reschedule, or cancel their own appointment. This does not expose other visitors or change an appointment.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'offerAppointmentRecoveryWorkflow',
    description: 'Open the first-party appointment recovery form only when the visitor says they need to recover an appointment. This only opens a form; it does not send a code or expose an appointment.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'dismissReceptionistWorkflow',
    description: 'Dismiss the visible first-party receptionist draft when the visitor clearly changes their mind. This can revoke an unconsumed review but cannot cancel an operation that has already started or completed.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  {
    name: 'lookupMeetingAvailability',
    description: 'Retrieve server-verified, private-event-safe availability. For one specific business-local calendar day, provide localDate as YYYY-MM-DD; otherwise provide a UTC window. Never infer or invent slots; if the lookup fails, offer an inquiry instead. This is read-only.',
    parameters: {
      type: 'OBJECT',
      properties: {
        fromUtc: { type: 'INTEGER', description: 'UTC start timestamp in milliseconds.' },
        toUtc: { type: 'INTEGER', description: 'UTC end timestamp in milliseconds, at most 14 days after now.' },
        localDate: { type: 'STRING', description: 'Specific calendar day in the administrator-configured booking timezone, YYYY-MM-DD.' }
      }
    }
  },
  {
    name: 'selectMeetingSlot',
    description: 'Mark one exact UTC start time returned by verified availability in the first-party booking or rescheduling review. The server rechecks it. This only selects a visible draft time; it never reserves or books it.',
    parameters: {
      type: 'OBJECT',
      properties: { startUtc: { type: 'INTEGER', description: 'Exact UTC timestamp from a verified availability result.' } },
      required: ['startUtc']
    }
  },
  {
    name: 'listMyAppointments',
    description: 'Read only the current visitor owner’s appointments when they ask about an existing booking. Returns minimal times and statuses; never returns names, email, Meet links, or event descriptions.',
    parameters: { type: 'OBJECT', properties: {} }
  },
  ...presentationDefinitions
];

const RECEPTIONIST_FLOW_TOOLS = new Map([
  ['offerInquiryWorkflow', 'inquiry'],
  ['offerBookingWorkflow', 'booking'],
  ['offerAppointmentManagement', 'manage'],
  ['offerAppointmentRecoveryWorkflow', 'recover']
]);
const RECEPTIONIST_EMPTY_TOOLS = new Set(['dismissReceptionistWorkflow']);
const RECEPTIONIST_INQUIRY_DRAFT_TOOLS = new Set(['offerInquiryWorkflow']);
const RECEPTIONIST_BOOKING_DRAFT_TOOLS = new Set(['offerBookingWorkflow']);
const RECEPTIONIST_BOOKING_FIELD_TOOLS = new Set(['updateBookingField']);

export function isReceptionistTool(name) {
  return RECEPTIONIST_FLOW_TOOLS.has(name) || RECEPTIONIST_EMPTY_TOOLS.has(name)
    || RECEPTIONIST_BOOKING_FIELD_TOOLS.has(name)
    || name === 'lookupMeetingAvailability' || name === 'selectMeetingSlot' || name === 'listMyAppointments';
}

function compactText(value, max) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const sentence = text.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim();
  if (sentence && sentence.length >= 50 && sentence.length <= max * 1.5) return sentence;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > 40 ? space : max)}.`;
}

function compactSchema(schema) {
  if (!schema || typeof schema !== 'object') return schema;
  if (typeof schema.description === 'string') schema.description = compactText(schema.description, 90);
  for (const value of Object.values(schema)) {
    if (Array.isArray(value)) value.forEach(compactSchema);
    else if (value && typeof value === 'object') compactSchema(value);
  }
  return schema;
}

export function getToolDeclarations({ exclude = [], compact = false } = {}) {
  const omitted = new Set(exclude);
  return definitions
    .filter((definition) => !omitted.has(definition.name))
    .map((definition) => {
      const copy = JSON.parse(JSON.stringify(definition));
      if (!compact) return copy;
      copy.description = compactText(copy.description, 190);
      copy.parameters = compactSchema(copy.parameters);
      return copy;
    });
}

const LIVE_EXCLUDED_TOOLS = Object.freeze(['presentProjectStep']);

export function getLiveToolDeclarations({ compact = true, exclude = [] } = {}) {
  return getToolDeclarations({ exclude: [...LIVE_EXCLUDED_TOOLS, ...exclude], compact });
}

const LIVE_TOOL_NAMES = new Set(getLiveToolDeclarations({ compact: false }).map(({ name }) => name));

export function isLiveToolAllowed(name) {
  return LIVE_TOOL_NAMES.has(name);
}

function projectOrError(projectId) {
  const project = projectById.get(projectId);
  if (!project) return { ok: false, code: 'UNKNOWN_PROJECT', message: 'Unknown project id' };
  return { ok: true, project };
}

function nodeOrError(project, nodeId) {
  if (!nodeId) return { ok: true, nodeId: null };
  if (!project.flowNodes.includes(nodeId)) return { ok: false, code: 'UNKNOWN_NODE', message: 'Unknown flow node' };
  return { ok: true, nodeId };
}


function targetParts(targetId) {
  if (typeof targetId !== 'string' || targetId.length > 160 || !TARGET_ID_RE.test(targetId)) return null;
  const parts = targetId.split(':');
  const kind = parts[0];
  if (kind === 'section') return SECTION_ROUTES[parts[1]] ? { kind, section: parts[1] } : null;
  if (kind === 'main-card') return ['journey', 'profile', 'projects'].includes(parts[1]) ? { kind, card: parts[1] } : null;
  if (kind === 'brain-panel') return parts.length === 2 && ['think', 'work', 'direction'].includes(parts[1]) ? { kind, panel: parts[1] } : null;
  if (kind === 'contact' || kind === 'about' || kind === 'journey') return parts.length === 1 ? { kind } : null;
  if (kind === 'control') return parts.length === 2 && CONTROL_IDS.has(parts[1]) ? { kind, control: parts[1] } : null;
  if (kind === 'journey-chapter' || kind === 'journey-tab') {
    const chapter = chapterById.get(parts[1]);
    return chapter && parts.length === 2 ? { kind, chapter } : null;
  }
  if (kind === 'journey-text' || kind === 'journey-chip') {
    const chapter = chapterById.get(parts[1]);
    return chapter && parts.length === 3 && TARGET_SLUG_RE.test(parts[2]) ? { kind, chapter, key: parts[2] } : null;
  }
  const project = projectById.get(parts[1]);
  if (!project) return null;
  if (kind === 'project' || kind === 'project-hero') return parts.length === 2 ? { kind, project } : null;
  if (kind === 'project-card') {
    if (parts.length === 2) return { kind, project };
    if (parts.length === 4 && parts[2] === 'tag' && TARGET_SLUG_RE.test(parts[3])) return { kind, project, tagKey: parts[3] };
    return null;
  }
  if (kind === 'project-tag') return parts.length === 3 && TARGET_SLUG_RE.test(parts[2]) ? { kind, project, key: parts[2] } : null;
  if (kind === 'project-overview') return parts.length === 3 && OVERVIEW_VIEWS.has(parts[2]) ? { kind, project, view: parts[2] } : null;
  if (kind === 'project-text') {
    if (parts.length !== 4 || !OVERVIEW_VIEWS.has(parts[2]) || !TARGET_SLUG_RE.test(parts[3])) return null;
    return { kind, project, view: parts[2], key: parts[3] };
  }
  if (kind === 'project-contribution') {
    if (parts.length === 2) return { kind, project };
    if (parts.length === 4 && parts[2] === 'block' && TARGET_SLUG_RE.test(parts[3])) return { kind, project, key: parts[3] };
    return null;
  }
  if (kind === 'flow') return parts.length === 2 ? { kind, project } : null;
  if (kind === 'flow-node') return parts.length === 3 && project.flowNodes.includes(parts[2]) ? { kind, project, nodeId: parts[2] } : null;
  if (kind === 'flow-link') {
    if (parts.length !== 3) return null;
    const [from, to] = parts[2].split('->');
    return from && to && project.flowNodes.includes(from) && project.flowNodes.includes(to) ? { kind, project, from, to } : null;
  }
  return null;
}

function validTargetId(targetId) {
  return Boolean(targetParts(targetId));
}

function targetNavigation(targetId) {
  const target = targetParts(targetId);
  if (!target) return null;
  if (target.kind === 'section') {
    return { type: 'navigate', section: target.section, route: SECTION_ROUTES[target.section], waitForTarget: targetId };
  }
  if (target.kind === 'main-card') {
    const section = target.card === 'profile' ? 'me' : target.card;
    return { type: 'navigate', section, route: SECTION_ROUTES[section], waitForTarget: targetId };
  }
  if (target.kind === 'brain-panel') return { type: 'navigate', section: 'brain', route: SECTION_ROUTES.brain, waitForTarget: targetId };
  if (target.kind === 'contact') return { type: 'openContact', route: '/contact', waitForTarget: targetId };
  if (target.kind === 'about') return { type: 'navigate', section: 'me', route: SECTION_ROUTES.me, waitForTarget: targetId };
  if (target.kind === 'journey') {
    return { type: 'navigate', section: 'journey', route: SECTION_ROUTES.journey, waitForTarget: targetId };
  }
  if (target.kind === 'journey-chapter' || target.kind === 'journey-tab' || target.kind === 'journey-text' || target.kind === 'journey-chip') {
    return { type: 'openJourneyChapter', chapterId: target.chapter.id, route: `/journey/${target.chapter.id}`, waitForTarget: targetId };
  }
  if (target.kind === 'flow' || target.kind === 'flow-node' || target.kind === 'flow-link') {
    const nodeId = target.nodeId || target.from || null;
    return {
      type: 'openProjectFlow',
      projectId: target.project.id,
      nodeId,
      route: `/projects/${target.project.id}/flow${nodeId ? `/${nodeId}` : ''}`,
      waitForTarget: targetId
    };
  }
  if (target.kind === 'project-card' || target.kind === 'main-card') {
    return { type: 'showProjectCard', projectId: target.project?.id || null, route: '/projects', waitForTarget: targetId };
  }
  return {
    type: 'openProject',
    projectId: target.project.id,
    route: target.project.route,
    waitForTarget: `project:${target.project.id}`
  };
}

function visualAction(name, args = {}) {
  const targetIds = Array.isArray(args.targetIds)
    ? args.targetIds
    : args.targetId
      ? [args.targetId]
      : [];
  if (targetIds.some((id) => !validTargetId(id))) {
    return { ok: false, code: 'UNKNOWN_TARGET', message: 'One or more target ids are not approved presentation targets' };
  }
  if (!['getVisibleElements', 'getElementDetails', 'clearVisualEffects', 'resetZoom'].includes(name) && !targetIds.length) {
    return { ok: false, code: 'TARGET_REQUIRED', message: 'A target id is required' };
  }
  const firstTarget = targetParts(targetIds[0]);
  let navigationRoute = targetNavigation(targetIds[0])?.route || null;
  if (name === 'expandElement' && firstTarget?.kind === 'project-card') navigationRoute = `/projects/${firstTarget.project.id}`;
  if (name === 'collapseElement' && firstTarget?.kind === 'flow') navigationRoute = `/projects/${firstTarget.project.id}`;
  if (name === 'expandElement' && firstTarget?.kind === 'flow-node') navigationRoute = `/projects/${firstTarget.project.id}/flow/${firstTarget.nodeId}`;
  if (name === 'highlightElement') {
    if (targetIds.length > 8) return { ok: false, code: 'TOO_MANY_TARGETS', message: 'Highlight at most eight targets at once' };
    const style = ['outline', 'glow', 'emphasis'].includes(args.style) ? args.style : 'glow';
    const sequence = args.sequence === true;
    const stepMs = Math.min(3000, Math.max(300, Number(args.stepMs) || 650));
    const first = targetParts(targetIds[0]);
    const quote = String(args.quote || '').replace(/\s+/g, ' ').trim().slice(0, 240);
    return {
      ok: true,
      action: {
        type: 'highlightElement',
        targetIds,
        style,
        sequence,
        stepMs,
        ...(quote ? { quote } : {}),
        navigationRoute,
        waitForTarget: targetIds[0]
      }
    };
  }
  if (name === 'spotlightElement') {
    const dim = Math.min(0.8, Math.max(0.2, Number(args.dim) || 0.52));
    return { ok: true, action: { type: 'spotlightElement', targetId: targetIds[0], dim, navigationRoute, waitForTarget: targetIds[0] } };
  }
  if (name === 'hoverElement') {
    return { ok: true, action: { type: 'hoverElement', targetId: targetIds[0], showTooltip: args.showTooltip !== false, navigationRoute, waitForTarget: targetIds[0] } };
  }
  if (name === 'expandElement' || name === 'collapseElement') {
    return { ok: true, action: { type: name, targetId: targetIds[0], navigationRoute, waitForTarget: targetIds[0] } };
  }
  if (name === 'pointToElement') {
    return { ok: true, action: { type: 'pointToElement', targetId: targetIds[0], label: String(args.label || '').slice(0, 40), navigationRoute, waitForTarget: targetIds[0] } };
  }
  if (name === 'scrollToElement') {
    return { ok: true, action: { type: 'scrollToElement', targetId: targetIds[0], navigationRoute, waitForTarget: targetIds[0] } };
  }
  if (name === 'zoomToElement') {
    const scale = Math.min(2, Math.max(1.1, Number(args.scale) || 1.35));
    return { ok: true, action: { type: 'zoomToElement', targetId: targetIds[0], scale, navigationRoute, waitForTarget: targetIds[0] } };
  }
  if (name === 'compareElements') {
    if (targetIds.length !== 2) return { ok: false, code: 'TWO_TARGETS_REQUIRED', message: 'compareElements needs exactly two targets' };
    return { ok: true, action: { type: 'compareElements', targetIds, label: String(args.label || '').slice(0, 80), navigationRoute, waitForTarget: targetIds[0] } };
  }
  if (name === 'navigateToElement') {
    const navigation = targetNavigation(targetIds[0]);
    if (!navigation) return { ok: false, code: 'UNKNOWN_TARGET', message: 'The target cannot be navigated to' };
    return { ok: true, actions: [navigation, { type: 'scrollToElement', targetId: targetIds[0], waitForTarget: targetIds[0] }] };
  }
  if (name === 'clearVisualEffects') return { ok: true, action: { type: 'clearVisualEffects' } };
  if (name === 'resetZoom') return { ok: true, action: { type: 'resetZoom' } };
  return null;
}

function traceWorkflowAction(args = {}) {
  const result = projectOrError(args.projectId);
  if (!result.ok) return result;
  const requested = Array.isArray(args.nodeIds) ? args.nodeIds : [];
  if (requested.some((nodeId) => !result.project.flowNodes.includes(nodeId))) {
    return { ok: false, code: 'UNKNOWN_NODE', message: 'One or more workflow nodes are unknown' };
  }
  const mode = ['all', 'sequence', 'branch'].includes(args.mode) ? args.mode : 'sequence';
  return {
    ok: true,
    action: {
      type: 'traceWorkflow',
      projectId: result.project.id,
      mode,
      nodeIds: requested,
      route: `/projects/${result.project.id}/flow`,
      navigationRoute: `/projects/${result.project.id}/flow`,
      waitForTarget: `flow-node:${result.project.id}:${result.project.flowNodes[0]}`
    }
  };
}

function validateReceptionistDraft(args, allowedFields = ['fullName', 'email', 'organization', 'summary', 'inquiryType']) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    return { ok: false, code: 'INVALID_ARGUMENTS', message: 'Draft details must be an object' };
  }
  const limits = { fullName: 120, email: 254, organization: 160, summary: 1200 };
  const allowed = new Set(allowedFields);
  if (Object.keys(args).some((key) => !allowed.has(key))) {
    return { ok: false, code: 'INVALID_ARGUMENTS', message: 'Only visitor-provided draft fields are accepted' };
  }
  const prefill = {};
  for (const [key, value] of Object.entries(args)) {
    if (key === 'inquiryType') {
      if (!['general', 'consulting', 'recruitment', 'partnership', 'media', 'other'].includes(value)) {
        return { ok: false, code: 'INVALID_DRAFT', message: 'Unknown inquiry category' };
      }
      prefill[key] = value;
      continue;
    }
    if (typeof value !== 'string' || value.length > limits[key] || /[\p{Cc}\p{Cf}]/u.test(value)) {
      return { ok: false, code: 'INVALID_DRAFT', message: `Invalid ${key} draft` };
    }
    if (value.trim()) prefill[key] = value.trim();
  }
  return { ok: true, prefill };
}

function validateBookingFieldUpdate(args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    return { ok: false, code: 'INVALID_ARGUMENTS', message: 'Booking field details must be an object' };
  }
  if (Object.keys(args).some((key) => key !== 'field' && key !== 'value')) {
    return { ok: false, code: 'INVALID_ARGUMENTS', message: 'Only the visible booking field and value are accepted' };
  }
  const limits = { fullName: 120, email: 254, organization: 160 };
  if (!Object.hasOwn(limits, args.field)) {
    return { ok: false, code: 'INVALID_DRAFT', message: 'Unknown booking field' };
  }
  if (typeof args.value !== 'string' || !args.value.trim()
    || args.value.length > limits[args.field] || /[\p{Cc}\p{Cf}]/u.test(args.value)) {
    return { ok: false, code: 'INVALID_DRAFT', message: `Invalid ${args.field} draft` };
  }
  return { ok: true, field: args.field, value: args.value.trim() };
}

export function validateToolCall(name, args = {}) {
  const definition = definitions.find((item) => item.name === name);
  if (!definition) return { ok: false, code: 'TOOL_NOT_ALLOWED', message: `Tool ${name} is not allowlisted` };

  if (RECEPTIONIST_INQUIRY_DRAFT_TOOLS.has(name)) {
    const draft = validateReceptionistDraft(args);
    return draft.ok ? { ok: true, receptionist: true, args: { prefill: draft.prefill } } : draft;
  }
  if (RECEPTIONIST_BOOKING_DRAFT_TOOLS.has(name)) {
    const draft = validateReceptionistDraft(args, ['fullName', 'email', 'organization']);
    return draft.ok ? { ok: true, receptionist: true, args: { prefill: draft.prefill } } : draft;
  }
  if (RECEPTIONIST_BOOKING_FIELD_TOOLS.has(name)) {
    const update = validateBookingFieldUpdate(args);
    return update.ok ? { ok: true, receptionist: true, args: { bookingField: { field: update.field, value: update.value } } } : update;
  }
  if (RECEPTIONIST_FLOW_TOOLS.has(name) || RECEPTIONIST_EMPTY_TOOLS.has(name) || name === 'listMyAppointments') {
    if (args && Object.keys(args).length) return { ok: false, code: 'INVALID_ARGUMENTS', message: 'This receptionist tool accepts no arguments' };
    return { ok: true, receptionist: true, args: {} };
  }
  if (name === 'lookupMeetingAvailability') {
    if (!args || typeof args !== 'object' || Array.isArray(args)
      || Object.keys(args).some((key) => !['fromUtc', 'toUtc', 'localDate'].includes(key))) {
      return { ok: false, code: 'INVALID_AVAILABILITY_WINDOW', message: 'Provide a valid UTC availability window' };
    }
    if (Object.hasOwn(args, 'localDate')) {
      const date = args.localDate;
      const timestamp = typeof date === 'string' ? Date.parse(`${date}T00:00:00.000Z`) : NaN;
      if (Object.hasOwn(args, 'fromUtc') || Object.hasOwn(args, 'toUtc') || typeof date !== 'string'
        || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(timestamp)
        || new Date(timestamp).toISOString().slice(0, 10) !== date) {
        return { ok: false, code: 'INVALID_AVAILABILITY_WINDOW', message: 'Provide one valid local calendar date' };
      }
      return { ok: true, receptionist: true, args: { localDate: date } };
    }
    if (!Number.isSafeInteger(args.fromUtc) || !Number.isSafeInteger(args.toUtc) || args.toUtc <= args.fromUtc) {
      return { ok: false, code: 'INVALID_AVAILABILITY_WINDOW', message: 'Provide a valid UTC availability window' };
    }
    return { ok: true, receptionist: true, args: { fromUtc: args.fromUtc, toUtc: args.toUtc } };
  }
  if (name === 'selectMeetingSlot') {
    if (!args || typeof args !== 'object' || Array.isArray(args)
      || Object.keys(args).length !== 1 || !Number.isSafeInteger(args.startUtc)) {
      return { ok: false, code: 'INVALID_SLOT', message: 'Select one exact verified UTC time' };
    }
    return { ok: true, receptionist: true, args: { startUtc: args.startUtc } };
  }

  if (name === 'getVisibleElements') return { ok: true, knowledge: true, args: {} };
  if (name === 'getElementDetails') {
    if (!validTargetId(args.targetId)) return { ok: false, code: 'UNKNOWN_TARGET', message: 'Unknown presentation target' };
    return { ok: true, knowledge: true, args: { targetId: args.targetId } };
  }
  if (name === 'clearVisualEffects' || name === 'resetZoom') return visualAction(name, args);
  if (name === 'traceConnection') {
    const result = projectOrError(args.projectId);
    if (!result.ok) return result;
    if (!result.project.flowNodes.includes(args.from) || !result.project.flowNodes.includes(args.to)) {
      return { ok: false, code: 'UNKNOWN_NODE', message: 'Both workflow nodes must be verified' };
    }
    return {
      ok: true,
      action: {
        type: 'traceConnection',
        projectId: result.project.id,
        from: args.from,
        to: args.to,
        route: `/projects/${result.project.id}/flow/${args.from}`,
        navigationRoute: `/projects/${result.project.id}/flow/${args.from}`,
        waitForTarget: `flow-node:${result.project.id}:${args.from}`
      }
    };
  }
  if (name === 'traceWorkflow') return traceWorkflowAction(args);
  if (['navigateToElement', 'highlightElement', 'spotlightElement', 'hoverElement', 'expandElement', 'collapseElement', 'pointToElement', 'scrollToElement', 'zoomToElement', 'compareElements'].includes(name)) {
    return visualAction(name, args);
  }
  if (name === 'openSection') {
    if (!Object.hasOwn(SECTION_ROUTES, args.section)) return { ok: false, code: 'UNKNOWN_SECTION', message: 'Unknown portfolio section' };
    return { ok: true, action: { type: 'navigate', section: args.section, route: SECTION_ROUTES[args.section], waitForTarget: `section:${args.section}` } };
  }
  if (name === 'openProject') {
    const result = projectOrError(args.projectId);
    if (!result.ok) return result;
    return { ok: true, action: { type: 'openProject', projectId: result.project.id, route: result.project.route, waitForTarget: `project:${result.project.id}` } };
  }
  if (name === 'openProjectFlow') {
    const result = projectOrError(args.projectId);
    if (!result.ok) return result;
    const node = nodeOrError(result.project, args.nodeId);
    if (!node.ok) return node;
    const route = node.nodeId ? `${result.project.route}/flow/${node.nodeId}` : `${result.project.route}/flow`;
    return { ok: true, action: { type: 'openProjectFlow', projectId: result.project.id, nodeId: node.nodeId, route, waitForTarget: node.nodeId ? `flow-node:${result.project.id}:${node.nodeId}` : `flow:${result.project.id}` } };
  }
  if (name === 'openJourneyChapter') {
    const chapter = chapterById.get(args.chapterId);
    if (!chapter) return { ok: false, code: 'UNKNOWN_CHAPTER', message: 'Unknown journey chapter' };
    return { ok: true, action: { type: 'openJourneyChapter', chapterId: chapter.id, route: chapter.route, waitForTarget: `journey-chapter:${chapter.id}` } };
  }
  if (name === 'openContact') {
    return { ok: true, action: { type: 'openContact', route: '/contact', waitForTarget: 'contact' } };
  }
  if (name === 'presentProject') {
    const result = projectOrError(args.projectId);
    if (!result.ok) return result;
    const node = nodeOrError(result.project, args.startNodeId);
    if (!node.ok) return node;
    const startIndex = node.nodeId ? result.project.flowNodes.indexOf(node.nodeId) : -1;
    const actions = [{
      type: 'presentationStart',
      projectId: result.project.id,
      includeFlow: args.includeFlow === true,
      startNodeId: node.nodeId,
      stepIndex: startIndex >= 0 ? startIndex + 1 : 0,
      totalSteps: result.project.flowNodes.length,
      label: result.project.title
    }];
    actions.push({ type: 'openProject', projectId: result.project.id, route: result.project.route, waitForTarget: `project:${result.project.id}` });
    if (args.includeFlow === true) {
      actions.push({
        type: 'openProjectFlow',
        projectId: result.project.id,
        nodeId: node.nodeId,
        route: node.nodeId ? `${result.project.route}/flow/${node.nodeId}` : `${result.project.route}/flow`,
        waitForTarget: node.nodeId ? `flow-node:${result.project.id}:${node.nodeId}` : `flow:${result.project.id}`
      });
      if (node.nodeId) {
        actions.push({
          type: 'highlightElement',
          targetIds: [`flow-node:${result.project.id}:${node.nodeId}`],
          style: 'glow',
          waitForTarget: `flow-node:${result.project.id}:${node.nodeId}`
        });
      }
    }
    return { ok: true, actions, action: actions[0] };
  }
  if (name === 'presentPortfolio') {
    const scope = args.scope || 'all';
    if (!['all', 'me', 'brain', 'journey', 'projects'].includes(scope)) return { ok: false, code: 'INVALID_PRESENTATION_SCOPE', message: 'Unknown portfolio presentation scope' };
    return { ok: true, action: { type: 'presentationTourStart', scope } };
  }
  if (name === 'presentProjectStep') {
    const result = projectOrError(args.projectId);
    if (!result.ok) return result;
    const node = nodeOrError(result.project, args.nodeId);
    if (!node.ok || !node.nodeId) return node.ok ? { ok: false, code: 'UNKNOWN_NODE', message: 'A flow node id is required' } : node;
    const stepIndex = result.project.flowNodes.indexOf(node.nodeId) + 1;
    return {
      ok: true,
      actions: [
        {
          type: 'presentationStep',
          projectId: result.project.id,
          nodeId: node.nodeId,
          stepIndex,
          totalSteps: result.project.flowNodes.length,
          label: node.nodeId
        },
        {
          type: 'openProjectFlow',
          projectId: result.project.id,
          nodeId: node.nodeId,
          route: `${result.project.route}/flow/${node.nodeId}`,
          waitForTarget: `flow-node:${result.project.id}:${node.nodeId}`
        },
        {
          type: 'highlightElement',
          targetIds: [`flow-node:${result.project.id}:${node.nodeId}`],
          style: 'glow',
          waitForTarget: `flow-node:${result.project.id}:${node.nodeId}`
        }
      ]
    };
  }
  if (name === 'pausePresentation') return { ok: true, action: { type: 'presentationPause' } };
  if (name === 'resumePresentation') return { ok: true, action: { type: 'presentationResume' } };
  if (name === 'endPresentation') return { ok: true, action: { type: 'presentationEnd' } };
  if (name === 'searchPortfolio') {
    const query = String(args.query || '').trim();
    if (!query) return { ok: false, code: 'QUERY_REQUIRED', message: 'A search query is required' };
    return { ok: true, knowledge: true, args: { query, limit: Math.min(8, Math.max(1, Number(args.limit) || 6)) } };
  }
  if (name === 'getProjectDossier') {
    const result = projectOrError(args.projectId);
    return result.ok ? { ok: true, knowledge: true, args: { projectId: result.project.id } } : result;
  }
  if (name === 'getProjectStep') {
    const result = projectOrError(args.projectId);
    if (!result.ok) return result;
    const node = nodeOrError(result.project, args.nodeId);
    if (!node.ok) return node;
    if (!node.nodeId) return { ok: false, code: 'UNKNOWN_NODE', message: 'A flow node id is required' };
    return { ok: true, knowledge: true, args: { projectId: result.project.id, nodeId: node.nodeId } };
  }
  if (name === 'getJourneyChapter') {
    const chapter = chapterById.get(args.chapterId);
    if (!chapter) return { ok: false, code: 'UNKNOWN_CHAPTER', message: 'Unknown journey chapter' };
    return { ok: true, knowledge: true, args: { chapterId: chapter.id } };
  }
  if (name === 'getCurrentView') {
    return { ok: true, knowledge: true, args: {} };
  }
  return { ok: false, code: 'TOOL_NOT_IMPLEMENTED', message: 'Tool is not implemented' };
}

async function overridesFor(db) {
  if (!db?.listKnowledgeOverrides) return [];
  try {
    return normalizeOverrides(await db.listKnowledgeOverrides());
  } catch {
    return [];
  }
}

async function executeKnowledgeTool(name, args, services) {
  const compact = services.compact === true;
  const overrides = await overridesFor(services.db);
  if (name === 'searchPortfolio') {
    const result = searchPortfolio(args.query, {
      overrides,
      limit: compact ? Math.min(4, args.limit || 4) : args.limit || 6,
      maxChars: compact ? 3000 : 7000
    });
    return {
      ok: true,
      action: null,
      actions: [],
      data: { query: result.query, results: result.results },
      modelResponse: {
        ok: true,
        content: result.text || 'No verified portfolio results found.',
        count: result.results.length,
        ...(compact ? { ids: result.results.map((item) => item.id) } : { results: result.results })
      }
    };
  }
  if (name === 'getProjectDossier') {
    const dossier = projectDossier(args.projectId, { overrides });
    if (!dossier) return { ok: false, error: { code: 'UNKNOWN_PROJECT', message: 'Unknown project id' }, action: null, actions: [] };
    return {
      ok: true,
      action: null,
      actions: [],
      data: dossier,
      modelResponse: { ok: true, content: dossierText(dossier, { compact }), project: dossier.id, title: dossier.title, steps: dossier.flow.length }
    };
  }
  if (name === 'getProjectStep') {
    const step = flowStep(args.projectId, args.nodeId, { overrides });
    if (!step) return { ok: false, error: { code: 'UNKNOWN_NODE', message: 'Unknown project step' }, action: null, actions: [] };
    const content = [
      `PROJECT: ${step.projectTitle}`,
      `STEP ${step.index}/${step.total}: ${step.title}`,
      step.explanation,
      `Previous: ${step.previous || 'none'}; Next: ${step.next || 'none'}.`,
      'This step is part of the larger process flow. Explain how it connects to the step before and after it.'
    ].join('\n');
    return { ok: true, action: null, actions: [], data: step, modelResponse: { ok: true, content, step: { id: step.nodeId, index: step.index, total: step.total, previous: step.previous, next: step.next } } };
  }
  if (name === 'getJourneyChapter') {
    const chapter = journeyChapter(args.chapterId, { overrides });
    if (!chapter) return { ok: false, error: { code: 'UNKNOWN_CHAPTER', message: 'Unknown journey chapter' }, action: null, actions: [] };
    return { ok: true, action: null, actions: [], data: chapter, modelResponse: { ok: true, content: compact ? chapter.text.slice(0, 4000) : chapter.text, chapter: chapter.id, title: chapter.title } };
  }
  if (name === 'getCurrentView') {
    const view = currentView(services.portfolioContext, { overrides, compact });
    return { ok: true, action: null, actions: [], data: { context: services.portfolioContext || null }, modelResponse: { ok: true, content: view.text || 'No current-view context is available.' } };
  }
  if (name === 'getVisibleElements') {
    const all = Array.isArray(services.portfolioContext?.targets) ? services.portfolioContext.targets : [];
    const visible = all.filter((target) => target.visible);
    const selected = (visible.length ? visible : all).slice(0, compact ? 24 : 40);
    const content = selected.length
      ? selected.map((target) => `${target.id} | ${target.kind} | ${target.label}${target.visible ? '' : ' (not currently visible)'} | actions: ${target.actions.join(', ') || 'none'}`).join('\n')
      : 'No approved presentation targets are currently registered.';
    return {
      ok: true,
      action: null,
      actions: [],
      data: { targets: selected },
      modelResponse: { ok: true, content, count: selected.length, ...(compact ? {} : { targets: selected }) }
    };
  }
  if (name === 'getElementDetails') {
    const all = Array.isArray(services.portfolioContext?.targets) ? services.portfolioContext.targets : [];
    const target = all.find((item) => item.id === args.targetId);
    if (!target) {
      return { ok: false, error: { code: 'UNKNOWN_TARGET', message: 'Target is not available in the current view' }, action: null, actions: [] };
    }
    const content = [
      `target: ${target.id}`,
      `kind: ${target.kind}`,
      `label: ${target.label}`,
      target.description ? `description: ${target.description}` : '',
      `actions: ${target.actions.join(', ') || 'none'}`,
      target.relationships.length ? `relationships: ${target.relationships.join(', ')}` : '',
      target.knowledgeRef ? `knowledge: ${target.knowledgeRef}` : '',
      `visible: ${target.visible ? 'yes' : 'no'}`
    ].filter(Boolean).join('\n');
    return { ok: true, action: null, actions: [], data: target, modelResponse: { ok: true, content, ...(compact ? {} : { target }) } };
  }
  return { ok: false, error: { code: 'TOOL_NOT_IMPLEMENTED', message: 'Knowledge tool is not implemented' }, action: null, actions: [] };
}

export async function executeToolCall(name, args = {}, services = {}) {
  const validation = validateToolCall(name, args);
  if (!validation.ok) {
    return {
      ok: false,
      error: { code: validation.code, message: validation.message },
      action: null,
      actions: [],
      modelResponse: { ok: false, error: validation.code }
    };
  }
  if (validation.receptionist) return executeReceptionistTool(name, validation.args, services);
  if (validation.knowledge) return executeKnowledgeTool(name, validation.args, services);

  const compact = services.compact === true;
  const actions = validation.actions || (validation.action ? [validation.action] : []);
  const action = actions[0] || null;
  let data = null;
  let content = null;
  if (name === 'presentProject') {
    const overrides = await overridesFor(services.db);
    const dossier = projectDossier(validation.actions.find((item) => item.projectId)?.projectId, { overrides });
    data = dossier;
    content = dossierText(dossier, { compact });
  } else if (name === 'presentProjectStep') {
    const overrides = await overridesFor(services.db);
    const step = flowStep(args.projectId, args.nodeId, { overrides });
    data = step;
    content = step ? `STEP ${step.index}/${step.total}: ${step.title}\n${step.explanation}\nPrevious: ${step.previous || 'none'}; Next: ${step.next || 'none'}.` : null;
  } else if (name === 'presentPortfolio') {
    const scope = validation.action?.scope || 'all';
    content = `A ${scope === 'all' ? 'portfolio-wide' : scope} guided presentation was requested. The interface must prepare and verify the first surface before it can report a start. Introduce the subject naturally without claiming a page or effect is visible.`;
  }
  const visual = actions.some((item) => ['highlightElement', 'spotlightElement', 'hoverElement', 'expandElement', 'collapseElement', 'pointToElement', 'traceConnection', 'traceWorkflow', 'scrollToElement', 'zoomToElement', 'resetZoom', 'compareElements', 'clearVisualEffects'].includes(item.type));
  return {
    ok: true,
    action,
    actions,
    data,
    modelResponse: {
      ok: true,
      ...(content ? { content } : {}),
      visual,
      navigationRequested: actions.some((item) => item.route && item.type !== 'presentationStart'),
      routes: actions.map((item) => item.route).filter(Boolean),
      message: compact
        ? (visual ? 'Visual queued; wait for frontend confirmation.' : actions.some((item) => item.route) ? 'Navigation queued; wait for confirmation.' : 'Presentation state updated.')
        : visual
          ? 'The interface will apply this visual action. Do not claim the element is already highlighted, open, zoomed or traced until the frontend confirmation arrives.'
          : actions.some((item) => item.route)
            ? 'The interface will apply this navigation. Do not claim it is already open until the visitor sees it or a Live confirmation arrives.'
            : 'Presentation state updated.'
    }
  };
}

async function executeReceptionistTool(name, args, services) {
  if (args.bookingField) {
    const action = { type: 'receptionistBookingField', field: args.bookingField.field, value: args.bookingField.value };
    return {
      ok: true,
      action,
      actions: [action],
      modelResponse: {
        ok: true,
        field: action.field,
        message: 'The visible booking field may be updated. The application will ignore it if the visitor is on another field or has already typed a correction. No booking or submission occurred.'
      }
    };
  }
  if (RECEPTIONIST_FLOW_TOOLS.has(name)) {
    const requestedWorkflow = RECEPTIONIST_FLOW_TOOLS.get(name);
    if (requestedWorkflow === 'recover' && services.recoveryAvailable !== true) {
      return {
        ok: false,
        error: { code: 'UNAVAILABLE', message: 'Appointment recovery is currently unavailable' },
        action: null,
        actions: [],
        modelResponse: { ok: false, error: 'APPOINTMENT_RECOVERY_UNAVAILABLE' }
      };
    }
    const workflow = requestedWorkflow === 'recover' ? 'manage' : requestedWorkflow;
    const action = {
      type: 'receptionistFlow',
      workflow,
      ...(Object.keys(args.prefill || {}).length ? { prefill: args.prefill } : {}),
      ...(requestedWorkflow === 'recover' ? { startRecovery: true } : {})
    };
    return {
      ok: true,
      action,
      actions: [action],
      modelResponse: {
        ok: true,
        workflow,
        message: requestedWorkflow === 'recover'
          ? 'The first-party recovery form is open. No verification code was sent and no appointment was exposed.'
          : 'The first-party receptionist form is open. Draft values are untrusted and must be visually reviewed. Spoken consent and spoken approval do not authorize any protected action; the first-party controls are required.'
      }
    };
  }

  if (RECEPTIONIST_EMPTY_TOOLS.has(name)) {
    return {
      ok: true,
      action: { type: 'receptionistDismiss' },
      actions: [{ type: 'receptionistDismiss' }],
      modelResponse: { ok: true, message: 'The visible draft or unconsumed review was dismissed. This cannot cancel an operation that already started or completed.' }
    };
  }

  if (!services.crm || (name === 'listMyAppointments' && !services.ownerHash)) {
    return { ok: false, error: { code: 'RECEPTIONIST_UNAVAILABLE', message: 'Receptionist information is unavailable' }, actions: [], action: null, modelResponse: { ok: false, error: 'RECEPTIONIST_UNAVAILABLE' } };
  }

  try {
    if (name === 'lookupMeetingAvailability') {
      const found = args.localDate
        ? await services.crm.availabilityForLocalDate(args.localDate)
        : await services.crm.availability(args);
      const slots = found.slots.slice(0, 8).map(({ startUtc, endUtc, timezone, localTime, localEndTime, utcOffset, endUtcOffset }) => ({
        startUtc, endUtc, timezone, localTime, localEndTime, utcOffset, endUtcOffset
      }));
      const action = {
        type: 'receptionistAvailability', timezone: found.timezone, durationMinutes: found.durationMinutes,
        meet: found.meet, suspended: found.suspended, slots
      };
      return {
        ok: true,
        actions: [action],
        action,
        data: { timezone: found.timezone, durationMinutes: found.durationMinutes, meet: found.meet, suspended: found.suspended, slots },
        modelResponse: {
          ok: true,
          timezone: found.timezone,
          durationMinutes: found.durationMinutes,
          googleMeet: found.meet,
          suspended: found.suspended,
          availableSlots: slots.map(({ localTime, localEndTime, timezone, utcOffset, endUtcOffset }) =>
            `${localTime}${localEndTime ? `–${localEndTime}` : ''} (${timezone}${utcOffset && endUtcOffset && utcOffset !== endUtcOffset ? `; UTC offset ${utcOffset} to ${endUtcOffset}` : ''})`),
          slots: slots.map(({ startUtc, localTime, localEndTime, timezone, utcOffset, endUtcOffset }) => ({
            startUtc, localTime, localEndTime, timezone, utcOffset, endUtcOffset
          })),
          message: found.suspended ? 'Booking is currently suspended.' : slots.length ? 'These are the only verified options returned for this window. Do not invent other times.' : 'No verified slots were returned for this window; offer an inquiry instead.'
        }
      };
    }

    if (name === 'selectMeetingSlot') {
      if (typeof services.crm.selectAvailabilitySlot !== 'function') {
        return { ok: false, error: { code: 'RECEPTIONIST_UNAVAILABLE', message: 'Verified availability is unavailable' }, actions: [], action: null,
          modelResponse: { ok: false, error: 'RECEPTIONIST_UNAVAILABLE', message: 'Do not select or confirm an unverified time.' } };
      }
      const slot = await services.crm.selectAvailabilitySlot(args.startUtc);
      if (!slot) {
        return { ok: false, error: { code: 'SLOT_UNAVAILABLE', message: 'This time is not currently available' }, actions: [], action: null,
          modelResponse: { ok: false, error: 'SLOT_UNAVAILABLE', message: 'That exact time is no longer verified. Retrieve current availability and offer only returned options.' } };
      }
      const action = { type: 'receptionistSlotSelection', slot };
      return {
        ok: true, action, actions: [action], data: { startUtc: slot.startUtc, endUtc: slot.endUtc, timezone: slot.timezone },
        modelResponse: {
          ok: true,
          selectedTime: `${slot.localTime}${slot.localEndTime ? `–${slot.localEndTime}` : ''} (${slot.timezone})`,
          message: 'The exact verified time is selected in the first-party form for visual review. It is not reserved; protected booking or rescheduling still requires a separate first-party confirmation.'
        }
      };
    }

    if (name === 'listMyAppointments') {
      const appointments = await services.crm.listAppointments(services.ownerHash);
      const visible = appointments.slice(0, 12).map(({ startUtc, timezone, status }) => ({ startUtc, timezone, status }));
      const locale = services.locale === 'fr' ? 'fr-CA' : 'en-CA';
      const lines = visible.map((appointment) => {
        const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: appointment.timezone || 'America/Toronto' }).format(appointment.startUtc);
        return `${when} (${appointment.timezone || 'America/Toronto'}) — ${appointment.status}`;
      });
      return {
        ok: true,
        actions: [],
        action: null,
        data: visible,
        modelResponse: { ok: true, appointments: lines, count: visible.length, message: 'Only appointments belonging to this visitor owner are included. For a change, open the first-party appointment manager; never change one from conversation.' }
      };
    }
  } catch (error) {
    const code = ['UNAVAILABLE', 'NOT_FOUND', 'FORBIDDEN'].includes(error?.code) ? error.code : 'RECEPTIONIST_UNAVAILABLE';
    return { ok: false, error: { code, message: 'Receptionist information is unavailable' }, actions: [], action: null, modelResponse: { ok: false, error: code, message: 'Do not invent availability or claim an appointment change. Offer an inquiry if appropriate.' } };
  }

  return { ok: false, error: { code: 'TOOL_NOT_IMPLEMENTED', message: 'Receptionist tool is not implemented' }, actions: [], action: null, modelResponse: { ok: false, error: 'TOOL_NOT_IMPLEMENTED' } };
}

export async function executeToolCalls(calls = [], services = {}) {
  const results = [];
  for (const call of calls.slice(0, 8)) results.push({ call, ...(await executeToolCall(call.name, call.args || {}, services)) });
  return results;
}
