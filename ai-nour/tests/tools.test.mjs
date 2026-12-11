import test from 'node:test';
import assert from 'node:assert/strict';
import { getLiveToolDeclarations, getToolDeclarations, isLiveToolAllowed, validateToolCall, executeToolCall } from '../src/tools/registry.js';

test('tool declarations are allowlisted and schema-shaped', () => {
  const tools = getToolDeclarations();
  const names = tools.map((tool) => tool.name).sort();
  for (const required of ['openContact', 'openJourneyChapter', 'openProject', 'openProjectFlow', 'openSection', 'presentProject', 'presentPortfolio', 'searchPortfolio', 'getProjectDossier', 'getProjectStep', 'getCurrentView', 'getVisibleElements', 'getElementDetails', 'highlightElement', 'spotlightElement', 'hoverElement', 'expandElement', 'collapseElement', 'pointToElement', 'traceConnection', 'traceWorkflow', 'navigateToElement', 'scrollToElement', 'zoomToElement', 'resetZoom', 'compareElements', 'clearVisualEffects']) {
    assert.ok(names.includes(required), required);
  }
  for (const required of ['offerInquiryWorkflow', 'offerBookingWorkflow', 'offerAppointmentManagement', 'lookupMeetingAvailability', 'listMyAppointments']) assert.ok(names.includes(required));
  assert.deepEqual(validateToolCall('presentPortfolio', { scope: 'journey' }).action,
    { type: 'presentationTourStart', scope: 'journey' });
  assert.equal(validateToolCall('presentPortfolio', { scope: 'external' }).ok, false);
  assert.equal(validateToolCall('pointToElement', { targetId: 'brain-panel:think' }).ok, true);
  assert.ok(!names.includes('sendEmail'));
  assert.ok(!names.includes('webResearch'));
  assert.ok(!names.some((name) => /confirm|execute.*crm|send.*email/i.test(name)));
  for (const tool of tools) assert.equal(tool.parameters.type, 'OBJECT');
});

test('valid navigation calls produce actions', () => {
  assert.deepEqual(validateToolCall('openProject', { projectId: 'safiy' }).action, {
    type: 'openProject', projectId: 'safiy', route: '/projects/safiy', waitForTarget: 'project:safiy'
  });
  assert.equal(validateToolCall('openProjectFlow', { projectId: 'acquisition', nodeId: 'demo' }).ok, true);
  assert.equal(validateToolCall('openJourneyChapter', { chapterId: 'education' }).ok, true);
  assert.equal(validateToolCall('openSection', { section: 'brain' }).ok, true);
  assert.equal(validateToolCall('openContact', {}).ok, true);
  const tour = validateToolCall('presentProject', { projectId: 'safiy', includeFlow: true });
  assert.equal(tour.ok, true);
  assert.equal(tour.actions.length, 3);
  assert.equal(tour.actions[0].type, 'presentationStart');
  assert.equal(tour.actions[2].type, 'openProjectFlow');
});

test('unknown tools, projects, sections and nodes are rejected', () => {
  assert.equal(validateToolCall('sendEmail', {}).ok, false);
  assert.equal(validateToolCall('openProject', { projectId: 'admin' }).ok, false);
  assert.equal(validateToolCall('openProject', { projectId: '../../etc/passwd' }).ok, false);
  assert.equal(validateToolCall('openSection', { section: 'secrets' }).ok, false);
  assert.equal(validateToolCall('openProjectFlow', { projectId: 'safiy', nodeId: 'nope' }).ok, false);
  assert.equal(validateToolCall('openJourneyChapter', { chapterId: 'nope' }).ok, false);
});

test('tool execution returns a model-safe response and action', async () => {
  const result = await executeToolCall('openProject', { projectId: 'safiy' });
  assert.equal(result.ok, true);
  assert.equal(result.modelResponse.routes[0], '/projects/safiy');
  assert.equal(result.modelResponse.navigationRequested, true);
  const rejected = await executeToolCall('openProject', { projectId: 'x' });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.action, null);
});

test('receptionist tools only prepare first-party drafts or retrieve owner-scoped minimal data', async () => {
  const unavailableRecovery = await executeToolCall('offerAppointmentRecoveryWorkflow', {}, { recoveryAvailable: false });
  assert.equal(unavailableRecovery.ok, false);
  assert.equal(unavailableRecovery.action, null);
  const availableRecovery = await executeToolCall('offerAppointmentRecoveryWorkflow', {}, { recoveryAvailable: true });
  assert.equal(availableRecovery.ok, true);
  assert.equal(availableRecovery.action.startRecovery, true);

  const offer = await executeToolCall('offerInquiryWorkflow', { fullName: 'Synthetic Visitor', email: 'visitor@example.invalid' }, { live: true });
  assert.deepEqual(offer.action, {
    type: 'receptionistFlow', workflow: 'inquiry',
    prefill: { fullName: 'Synthetic Visitor', email: 'visitor@example.invalid' }
  });
  assert.equal('confirmationToken' in offer, false);
  assert.doesNotMatch(JSON.stringify(offer.modelResponse), /visitor@example\.invalid|Synthetic Visitor/);
  assert.match(offer.modelResponse.message, /first-party controls/i);
  assert.equal(validateToolCall('offerBookingWorkflow', { details: { email: 'x' } }).ok, false);
  assert.equal(validateToolCall('offerBookingWorkflow', { email: 'visitor@example.invalid', summary: 'not a booking field' }).ok, false,
    'Booking must not accept inquiry-only draft fields');
  const bookingField = await executeToolCall('updateBookingField', { field: 'email', value: 'visitor@example.invalid' }, {});
  assert.deepEqual(bookingField.action, {
    type: 'receptionistBookingField', field: 'email', value: 'visitor@example.invalid'
  });
  assert.equal(validateToolCall('updateBookingField', { field: 'summary', value: 'x' }).ok, false);
  assert.equal(validateToolCall('updateBookingField', { field: 'email', value: '' }).ok, false);
  assert.equal(validateToolCall('updateBookingField', { field: 'fullName', value: 'x', extra: true }).ok, false);
  assert.equal(validateToolCall('offerInquiryWorkflow', { email: 'visitor@example.invalid', consent: { store: true } }).ok, false);
  assert.equal(validateToolCall('offerInquiryWorkflow', { fullName: 'x'.repeat(121) }).ok, false);
  assert.equal(validateToolCall('lookupMeetingAvailability', { fromUtc: 1, toUtc: 1 }).ok, false);
  assert.equal(validateToolCall('lookupMeetingAvailability', { localDate: '2026-12-09' }).ok, true);
  assert.equal(validateToolCall('lookupMeetingAvailability', { localDate: '2026-02-31' }).ok, false);
  assert.equal(validateToolCall('lookupMeetingAvailability', { localDate: '2026-13-09' }).ok, false);
  assert.equal(validateToolCall('lookupMeetingAvailability', { localDate: '2026-12-09', fromUtc: 1 }).ok, false);
  assert.equal(validateToolCall('selectMeetingSlot', { startUtc: 1, confirmationToken: 'secret' }).ok, false);

  const crm = {
    availability: async () => ({ timezone: 'America/Toronto', durationMinutes: 20, meet: true, suspended: false, slots: [
      { startUtc: 10, endUtc: 20, timezone: 'America/Toronto', localTime: '2026-12-10 10:00', localEndTime: '2026-12-10 10:20', privateEventTitle: 'must not leak' }
    ] }),
    availabilityForLocalDate: async (localDate) => {
      assert.equal(localDate, '2026-12-10');
      return { timezone: 'America/Toronto', durationMinutes: 20, meet: true, suspended: false, slots: [
        { startUtc: 10, endUtc: 20, timezone: 'America/Toronto', localTime: '2026-12-10 10:00', localEndTime: '2026-12-10 10:20' }
      ] };
    },
    selectAvailabilitySlot: async () => ({ startUtc: 10, endUtc: 20, timezone: 'America/Toronto', localTime: '2026-12-10 10:00', localEndTime: '2026-12-10 10:20', durationMinutes: 20, meet: true }),
    listAppointments: async (owner) => {
      assert.equal(owner, 'current-owner');
      return [{ id: 'private-id', startUtc: Date.UTC(2026, 11, 10, 15), endUtc: Date.UTC(2026, 11, 10, 15, 20), timezone: 'America/Toronto', status: 'confirmed', revision: 3, meetLink: 'https://meet.google.com/private' }];
    }
  };
  const availability = await executeToolCall('lookupMeetingAvailability', { fromUtc: 1, toUtc: 2 }, { crm });
  assert.deepEqual(availability.modelResponse.availableSlots, ['2026-12-10 10:00–2026-12-10 10:20 (America/Toronto)']);
  assert.equal(availability.action.type, 'receptionistAvailability');
  assert.equal(JSON.stringify(availability.modelResponse).includes('privateEventTitle'), false);
  const dateAvailability = await executeToolCall('lookupMeetingAvailability', { localDate: '2026-12-10' }, { crm });
  assert.equal(dateAvailability.modelResponse.slots[0].startUtc, 10);
  const selection = await executeToolCall('selectMeetingSlot', { startUtc: 10 }, { crm });
  assert.equal(selection.action.type, 'receptionistSlotSelection');
  assert.match(selection.modelResponse.message, /not reserved/i);
  const appointments = await executeToolCall('listMyAppointments', {}, { crm, ownerHash: 'current-owner' });
  assert.equal(appointments.modelResponse.count, 1);
  assert.equal(JSON.stringify(appointments.modelResponse).includes('private-id'), false);
  assert.equal(JSON.stringify(appointments.modelResponse).includes('meet.google.com'), false);
  assert.equal(JSON.stringify(appointments.modelResponse).includes('revision'), false);
});

test('knowledge tools return verified project and step content', async () => {
  const db = { listKnowledgeOverrides: async () => [] };
  const dossier = await executeToolCall('getProjectDossier', { projectId: 'acquisition' }, { db });
  assert.equal(dossier.ok, true);
  assert.match(dossier.modelResponse.content, /Customer Acquisition/);
  assert.match(dossier.modelResponse.content, /never mergers and acquisitions/i);
  assert.match(dossier.modelResponse.content, /Nour's contribution/i);
  const step = await executeToolCall('getProjectStep', { projectId: 'acquisition', nodeId: 'demo' }, { db });
  assert.equal(step.ok, true);
  assert.match(step.modelResponse.content, /AI-powered demonstrations/);
  const search = await executeToolCall('searchPortfolio', { query: 'Safiy-Agent contextual assistant' }, { db });
  assert.equal(search.ok, true);
  assert.ok(search.modelResponse.results.length > 0);
});

test('presentation targets and visual actions are validated', () => {
  const highlight = validateToolCall('highlightElement', {
    targetIds: ['flow-node:acquisition:demo', 'project-overview:acquisition:what'],
    style: 'emphasis',
    sequence: true,
    stepMs: 900
  });
  assert.equal(highlight.ok, true);
  assert.equal(highlight.action.type, 'highlightElement');
  assert.deepEqual(highlight.action.targetIds, ['flow-node:acquisition:demo', 'project-overview:acquisition:what']);
  assert.equal(highlight.action.style, 'emphasis');
  assert.equal(highlight.action.sequence, true);
  assert.equal(highlight.action.stepMs, 900);

  assert.equal(validateToolCall('highlightElement', { targetId: 'body > script' }).ok, false);
  assert.equal(validateToolCall('highlightElement', { targetId: 'flow-node:acquisition:invented' }).ok, false);
  assert.equal(validateToolCall('highlightElement', { targetId: 'project-card:acquisition:tag:sales-strategy' }).ok, true);
  assert.equal(validateToolCall('highlightElement', { targetId: 'project-text:acquisition:what:an-ai-assisted-customer-acquisition-system-abc123' }).ok, true);
  assert.equal(validateToolCall('highlightElement', { targetId: 'project-card:acquisition:tag:0' }).ok, false);
  assert.equal(validateToolCall('spotlightElement', { targetId: 'project-card:acquisition' }).ok, true);
  assert.equal(validateToolCall('hoverElement', { targetId: 'journey-tab:education' }).ok, true);
  assert.equal(validateToolCall('expandElement', { targetId: 'flow-node:acquisition:demo' }).ok, true);
  assert.equal(validateToolCall('compareElements', { targetIds: ['project:acquisition'] }).ok, false);
  assert.equal(validateToolCall('compareElements', { targetIds: ['project:acquisition', 'project:safiy'] }).ok, true);
  assert.equal(validateToolCall('traceConnection', { projectId: 'acquisition', from: 'demo', to: 'outreach' }).ok, true);
  assert.equal(validateToolCall('traceConnection', { projectId: 'acquisition', from: 'demo', to: 'nope' }).ok, false);
  assert.equal(validateToolCall('traceWorkflow', { projectId: 'acquisition', mode: 'branch' }).ok, true);
  assert.equal(validateToolCall('traceWorkflow', { projectId: 'acquisition', nodeIds: ['nope'] }).ok, false);
  assert.equal(validateToolCall('zoomToElement', { targetId: 'flow-node:acquisition:demo', scale: 1.5 }).ok, true);
  assert.equal(validateToolCall('resetZoom', {}).ok, true);
  assert.equal(validateToolCall('clearVisualEffects', {}).ok, true);
  const navigate = validateToolCall('navigateToElement', { targetId: 'flow-node:acquisition:demo' });
  assert.equal(navigate.ok, true);
  assert.equal(navigate.actions[0].type, 'openProjectFlow');
  assert.equal(navigate.actions[1].type, 'scrollToElement');
});

test('visible element tools use only the registered portfolio targets', async () => {
  const portfolioContext = {
    section: 'projects',
    targets: [
      { id: 'project:acquisition', kind: 'project', label: 'Customer Acquisition', description: 'Revenue project', actions: ['highlight', 'point'], relationships: [], knowledgeRef: 'project:acquisition', visible: true },
      { id: 'flow-node:acquisition:demo', kind: 'flow-node', label: 'AI-powered demonstrations', description: 'Personalized demos', actions: ['highlight', 'trace'], relationships: [], knowledgeRef: 'project:acquisition:flow:demo', visible: false }
    ]
  };
  const visible = await executeToolCall('getVisibleElements', {}, { portfolioContext });
  assert.equal(visible.ok, true);
  assert.match(visible.modelResponse.content, /project:acquisition/);
  assert.doesNotMatch(visible.modelResponse.content, /flow-node:acquisition:demo/);
  const details = await executeToolCall('getElementDetails', { targetId: 'project:acquisition' }, { portfolioContext });
  assert.equal(details.ok, true);
  assert.match(details.modelResponse.content, /Customer Acquisition/);
  const unknown = await executeToolCall('getElementDetails', { targetId: 'project:invented' }, { portfolioContext });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error.code, 'UNKNOWN_TARGET');
});

test('presentation steps carry render readiness and progress metadata', () => {
  const start = validateToolCall('presentProject', { projectId: 'acquisition', includeFlow: true, startNodeId: 'demo' });
  assert.equal(start.ok, true);
  assert.equal(start.actions[0].stepIndex, 5);
  assert.equal(start.actions[0].totalSteps, 9);
  assert.equal(start.actions[1].waitForTarget, 'project:acquisition');
  assert.equal(start.actions[2].waitForTarget, 'flow-node:acquisition:demo');
  assert.equal(start.actions[3].type, 'highlightElement');
  assert.equal(start.actions[3].targetIds[0], 'flow-node:acquisition:demo');
  const step = validateToolCall('presentProjectStep', { projectId: 'acquisition', nodeId: 'outreach' });
  assert.equal(step.ok, true);
  assert.equal(step.actions[0].stepIndex, 6);
  assert.equal(step.actions[0].totalSteps, 9);
  assert.equal(step.actions[1].waitForTarget, 'flow-node:acquisition:outreach');
  assert.equal(step.actions[2].type, 'highlightElement');
  assert.equal(step.actions[2].targetIds[0], 'flow-node:acquisition:outreach');
});

test('Live declarations can omit the model-driven presentation step tool', () => {
  const tools = getToolDeclarations({ exclude: ['presentProjectStep'] });
  assert.equal(tools.some((tool) => tool.name === 'presentProjectStep'), false);
  assert.equal(tools.some((tool) => tool.name === 'presentProject'), true);
});

test('Live tool declarations expose only narrow receptionist capabilities and exclude protected execution', () => {
  const names = getLiveToolDeclarations().map((tool) => tool.name);
  for (const included of ['offerInquiryWorkflow', 'offerBookingWorkflow', 'updateBookingField', 'offerAppointmentManagement', 'offerAppointmentRecoveryWorkflow', 'dismissReceptionistWorkflow', 'lookupMeetingAvailability', 'selectMeetingSlot', 'listMyAppointments']) {
    assert.equal(names.includes(included), true, included);
    assert.equal(isLiveToolAllowed(included), true, included);
  }
  for (const excluded of ['presentProjectStep', 'executeCrmAction', 'confirmBooking', 'sendEmail', 'requestRecoveryCode']) {
    assert.equal(names.includes(excluded), false, excluded);
    assert.equal(isLiveToolAllowed(excluded), false, excluded);
  }
});

test('Live tool declarations and responses use compact schemas and avoid duplicate payloads', async () => {
  const full = getToolDeclarations({ exclude: ['presentProjectStep'] });
  const compact = getToolDeclarations({ exclude: ['presentProjectStep'], compact: true });
  assert.ok(JSON.stringify(compact).length < JSON.stringify(full).length);
  assert.equal(compact.some((tool) => tool.name === 'presentProjectStep'), false);

  const db = { listKnowledgeOverrides: async () => [] };
  const search = await executeToolCall('searchPortfolio', { query: 'Safiy-Agent contextual assistant' }, { db, compact: true });
  assert.equal(search.ok, true);
  assert.ok(search.modelResponse.content.length > 0);
  assert.equal(search.modelResponse.results, undefined);
  assert.ok(Array.isArray(search.modelResponse.ids));

  const dossier = await executeToolCall('getProjectDossier', { projectId: 'acquisition' }, { db, compact: true });
  assert.match(dossier.modelResponse.content, /Steps: target:/);
  assert.doesNotMatch(dossier.modelResponse.content, /Process steps:/);
  assert.doesNotMatch(dossier.modelResponse.content, /Related journey:/);

  const tour = await executeToolCall('presentProject', { projectId: 'acquisition' }, { db, compact: true });
  assert.match(tour.modelResponse.content, /Nour's contribution/);
  assert.doesNotMatch(tour.modelResponse.content, /Process steps:/);
  assert.match(tour.modelResponse.message, /queued/);

  const ctx = { section: 'projects', targets: [{ id: 'project:acquisition', kind: 'project', label: 'Customer Acquisition', description: 'Revenue project', actions: ['highlight'], relationships: [], knowledgeRef: 'project:acquisition', visible: true }] };
  const visible = await executeToolCall('getVisibleElements', {}, { portfolioContext: ctx, compact: true });
  assert.equal(visible.modelResponse.targets, undefined);
  const details = await executeToolCall('getElementDetails', { targetId: 'project:acquisition' }, { portfolioContext: ctx, compact: true });
  assert.equal(details.modelResponse.target, undefined);
  assert.match(details.modelResponse.content, /Customer Acquisition/);
  const view = await executeToolCall('getCurrentView', {}, { portfolioContext: ctx, compact: true });
  assert.doesNotMatch(view.modelResponse.content, /Process steps:/);
});
