// Run after npm run build. Supply PLAYWRIGHT_MODULE for an external Playwright install.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { PAGES_HEADERS } from './pages-headers.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.NUPA_DESKTOP_RESULTS || 'dist/audit/nupa-desktop';
const dist = resolve('dist');
const portfolio = 'https://portfolio.test';
const api = 'https://api.nourchkair.com';
const fixtureDir = await mkdtemp(join(tmpdir(), 'nupa-desktop-'));
let browser;

try {
  // One second of silent PCM so the fake microphone does not trigger barge-in.
  const fixture = join(fixtureDir, 'silence.wav');
  const wav = Buffer.alloc(44 + 48_000 * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(48_000, 24);
  wav.writeUInt32LE(96_000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  await writeFile(fixture, wav);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${fixture}`]
  });
  await mkdir(output, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.__NUPA_FULL_TOUR__ = true;
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__nourCspViolations ||= [];
      window.__nourCspViolations.push({
        directive: event.violatedDirective,
        blockedURI: event.blockedURI
      });
    });
    const getMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.testMicTracks = [];
    window.scheduledVoice = 0;
    window.voiceAudioSchedule = [];
    const MicWorklet = window.AudioWorkletNode;
    if (MicWorklet) {
      window.AudioWorkletNode = class extends MicWorklet {
        constructor(...args) {
          super(...args);
          if (args[1] === 'nupa-mic-resampler') window.testMicPort = this.port;
        }
      };
    }
    const createProcessor = AudioContext.prototype.createScriptProcessor;
    AudioContext.prototype.createScriptProcessor = function (...args) {
      window.testMicProcessor = createProcessor.apply(this, args);
      return window.testMicProcessor;
    };
    const startAudio = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.scheduledVoice++;
      window.testOutputContext = this.context;
      const observedAt = performance.now();
      const when = typeof args[0] === 'number' ? args[0] : this.context.currentTime;
      window.voiceAudioSchedule.push({ observedAt, scheduledAt: observedAt + Math.max(0, (when - this.context.currentTime) * 1000) });
      return startAudio.apply(this, args);
    };
    navigator.mediaDevices.getUserMedia = async (options) => {
      const stream = await getMedia(options);
      window.testMicTracks.push(...stream.getTracks());
      if (window.holdMic) await new Promise((resolve) => { window.releaseMic = resolve; });
      return stream;
    };
    localStorage.setItem('nour-os-scene', '3');
    localStorage.setItem('nour-os-locale', 'fr');
    localStorage.setItem('ainour:locale', 'fr');
  });

  const resetsAt = Date.now() + 3_600_000;
  const sessions = new Map();
  const chatSessions = [];
  const ticketSessions = [];
  const unexpectedRequests = [];
  let remainingMs = 600_000;
  let releaseChat;
  const cancelRequestStarted = Promise.withResolvers();
  const cancelReply = Promise.withResolvers();
  let failChat = false;
  let lateTool;
  let completeLateTool;
  const toolStarted = Promise.withResolvers();
  let gateway;
  let ends = 0;
  let allowVoice = true;
  let capacityOnce = false;
  let socketReady = Promise.withResolvers();
  let toolAcknowledged = Promise.withResolvers();
  const mockAvailabilitySlots = [];
  const mockAppointments = [];
  let receptionistWrites = 0;
  let receptionistActionCalls = 0;
  const typedCancelSeen = Promise.withResolvers();
  let expectedTypedCancelId = null;
  const resumeBusy = Promise.withResolvers();
  const resumeReceived = Promise.withResolvers();
  const portfolioOpeningPrompt = Promise.withResolvers();
  const portfolioAutoPrompt = Promise.withResolvers();
  const portfolioSegment3Prompt = Promise.withResolvers();
  const portfolioCheckInPrompt = Promise.withResolvers();
  const portfolioBrowsingPrompt = Promise.withResolvers();
  const pausedSpeechEnds = Promise.withResolvers();
  let localSpeechEnds = 0;
  let firstResumeId;
  const withTimeout = (promise, message, delay = 8_000) => Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), delay).unref())
  ]);
  const sendFrame = (frame) => gateway.send(JSON.stringify(frame));
  const sendAllowance = (extra = {}) => sendFrame({ gateway: { remainingMs, resetsAt, ...extra } });
  await context.routeWebSocket('**/*', (socket) => {
    if (socket.url() !== 'wss://api.nourchkair.com/api/live/gateway') {
      unexpectedRequests.push(socket.url());
      return socket.close();
    }
    gateway = socket;
    socketReady.resolve(socket);
    socket.onMessage((wire) => {
      const frame = JSON.parse(wire);
      if (frame.speechEnded && ++localSpeechEnds === 2) pausedSpeechEnds.resolve();
      if (frame.toolResponse) {
        assert.doesNotMatch(JSON.stringify(frame.toolResponse), /(?:visitor|elodie)@example\.invalid|confirmationToken|recovery(?:Capability|Code)/i,
          'Receptionist tool results must not return contact data or bearer capabilities to the model');
        toolAcknowledged.resolve();
        if (frame.toolResponse.functionResponses?.some(({ name }) =>
          ['offerInquiryWorkflow', 'offerBookingWorkflow', 'updateBookingField', 'offerAppointmentManagement', 'offerAppointmentRecoveryWorkflow', 'dismissReceptionistWorkflow', 'lookupMeetingAvailability', 'selectMeetingSlot', 'listMyAppointments'].includes(name))) {
          sendFrame({ serverContent: { turnComplete: true } });
        }
      }
      if (frame.clientContent?.typedId) {
        const { typedId, turns } = frame.clientContent;
        const typedText = turns[0].parts[0].text;
        if (typedText === 'Cancel this typed Live response.') {
          expectedTypedCancelId = typedId;
          sendFrame({ gateway: { typedId, typedStatus: 'accepted' } });
          sendFrame({ serverContent: { outputTranscription: { text: 'Partial typed Live output before cancellation.' } } });
          return;
        }
        assert.equal(typedText, 'Can I type while you listen?');
        sendFrame({ gateway: { typedId, typedStatus: 'accepted' } });
        sendFrame({ serverContent: { outputTranscription: { text: 'Yes. Text and voice share this conversation.' } } });
        sendFrame({ gateway: { typedId, typedStatus: 'completed', reply: 'Yes. Text and voice share this conversation.' } });
        sendFrame({ serverContent: { turnComplete: true } });
      }
      if (frame.typedCancel) {
        assert.equal(frame.typedCancel, expectedTypedCancelId, 'Stop should cancel the matching typed Live turn');
        typedCancelSeen.resolve(frame.typedCancel);
        sendFrame({ gateway: { typedId: frame.typedCancel, typedStatus: 'interrupted', cancelled: true } });
        sendFrame({ serverContent: { turnComplete: true } });
      }
      if (frame.clientContent?.resumeId) {
        const { resumeId, turns } = frame.clientContent;
        if (!firstResumeId) {
          firstResumeId = resumeId;
          sendFrame({ gateway: { resumeId, resumeStatus: 'busy' } });
          resumeBusy.resolve();
        } else {
          assert.equal(resumeId, firstResumeId);
          sendFrame({ gateway: { resumeId, resumeStatus: 'accepted' } });
          resumeReceived.resolve(turns[0].parts[0].text);
        }
      }
      if (frame.clientContent?.turnComplete && !frame.clientContent?.typedId && !frame.clientContent?.resumeId) {
        const text = frame.clientContent.turns?.[0]?.parts?.[0]?.text || '';
        if (text.startsWith('[Portfolio presentation segment 1/') && text.includes(': Nour’s background]')) portfolioOpeningPrompt.resolve(text);
        if (text.startsWith('[Portfolio presentation segment 2/') && text.includes(': How Nour thinks]')) portfolioAutoPrompt.resolve(text);
        if (text.startsWith('[Portfolio presentation segment 3/')) portfolioSegment3Prompt.resolve(text);
        if (text.startsWith('[Portfolio presentation segment 4/')) portfolioCheckInPrompt.resolve(text);
        if (text.startsWith('[Portfolio presentation segment 5/')) portfolioBrowsingPrompt.resolve(text);
      }
      if (!frame.end) return;
      ends++;
      remainingMs -= 8_000;
      sendAllowance({ ended: true, code: 'END' });
      socket.close({ code: 1000, reason: 'ended' });
    });
  });
  await context.route('**/*', async (route) => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin === portfolio) {
      const file = resolve(dist, `.${pathname === '/' ? '/index.html' : pathname}`);
      assert.ok(file.startsWith(`${dist}${sep}`));
      return route.fulfill({ path: file, headers: PAGES_HEADERS }).catch(() => route.fulfill({ status: 404 }));
    }
    if (origin !== api) {
      unexpectedRequests.push(request.url());
      return route.abort();
    }
    const headers = {
      'access-control-allow-origin': portfolio,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, x-owner-token, x-prototype-key'
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const json = (body, status = 200) => route.fulfill({ status, headers, json: body });
    const body = request.postDataJSON();
    if (pathname === '/api/owner') return json({ ownerToken: 'mock-anonymous-owner' });
    if (pathname === '/api/contact/session') {
      return json({ ownerToken: 'mock-contact-owner', session: { id: 'mock-contact-session' } });
    }
    assert.equal(request.headers()['x-prototype-key'] || '', '');
    assert.equal(request.headers()['x-owner-token'], pathname.startsWith('/api/contact/')
      ? 'mock-contact-owner' : 'mock-anonymous-owner');
    if (pathname === '/api/meta') return json({
      flags: { assistant_enabled: true, text_enabled: true, live_enabled: allowVoice },
      voiceGateway: allowVoice, voiceAllowance: { remainingMs, resetsAt }
    });
    if (pathname === '/api/session') {
      assert.deepEqual(
        [body.consent.age18, body.consent.termsVersion, body.consent.privacyVersion],
        [true, '2026-12-08-v2.1', '2026-12-08-v2.1']
      );
      assert.equal(body.consent.termsAccepted, true);
      assert.equal(body.consent.privacyAccepted, true);
      assert.equal(body.consent.acceptedAction, 'lets_explore');
      const session = { id: `session-${sessions.size + 1}`, locale: body.locale, messages: [] };
      sessions.set(session.id, session);
      return json({ session });
    }
    if (pathname.startsWith('/api/session/')) return json({ session: sessions.get(pathname.split('/').at(-1)) });
    if (pathname === '/api/chat') {
      chatSessions.push(body.sessionId);
      if (body.message === 'Explain Dispatch cancellation fixture.') {
        cancelRequestStarted.resolve();
        await cancelReply.promise;
        return json({ sessionId: body.sessionId, locale: 'en', reply: 'Obsolete cancelled answer.',
          actions: [{ type: 'navigate', section: 'home' }] }).catch(() => {});
      }
      if (failChat) return json({ error: { code: 'PROVIDER_ERROR' } }, 502);
      if (body.message === 'Where did Nour work on dispatch?') {
        const reply = 'Nour worked on Dispatch intake, from how a request enters the system to the customer reference.';
        sessions.get(body.sessionId).messages.push({ role: 'user', content: body.message }, { role: 'assistant', content: reply });
        return json({ sessionId: body.sessionId, locale: 'en', reply, actions: [],
          sourceLink: { label: 'Open in portfolio', route: '/projects/h2ops', title: 'Dispatch' } });
      }
      if (!releaseChat && chatSessions.length === 1) await new Promise((done) => { releaseChat = done; });
      const reply = body.message.includes('present')
        ? 'Safiy connects customer signals to a clear next action. The portfolio shows the workflow and the choices behind it.'
        : body.message.includes('listen') ? 'Yes. Text and voice share this conversation.' :
          'The conversation stays available as you explore the portfolio.';
      sessions.get(body.sessionId).messages.push({ role: 'user', content: body.message }, { role: 'assistant', content: reply });
      return json({ sessionId: body.sessionId, locale: 'en', reply,
        actions: chatSessions.length === 1 ? [{ type: 'navigate', section: 'home' }] : [] });
    }
    if (pathname === '/api/live/gateway-ticket') {
      if (capacityOnce) {
        capacityOnce = false;
        return json({ error: { code: 'LIVE_SESSION_LIMIT', message: 'Voice capacity is temporarily full' } }, 409);
      }
      ticketSessions.push(body.sessionId);
      return json({ sessionId: body.sessionId, gatewayId: 'mock-gateway', ticket: 'mock-ticket', remainingMs, resetsAt });
    }
    if (pathname === '/api/tools/execute') {
      if (body.name === 'updateBookingField') {
        const action = { type: 'receptionistBookingField', field: body.args?.field, value: body.args?.value };
        return json({ ok: true, action, actions: [action], modelResponse: { ok: true, field: body.args?.field, message: 'Visible field only.' } });
      }
      if (['offerInquiryWorkflow', 'offerBookingWorkflow', 'offerAppointmentManagement', 'offerAppointmentRecoveryWorkflow', 'dismissReceptionistWorkflow'].includes(body.name)) {
        const workflow = body.name === 'offerBookingWorkflow' ? 'booking'
          : body.name === 'offerAppointmentManagement' || body.name === 'offerAppointmentRecoveryWorkflow' ? 'manage' : 'inquiry';
        const action = body.name === 'dismissReceptionistWorkflow'
          ? { type: 'receptionistDismiss' }
          : { type: 'receptionistFlow', workflow, ...(Object.keys(body.args || {}).length ? { prefill: body.args } : {}),
            ...(body.name === 'offerAppointmentRecoveryWorkflow' ? { startRecovery: true } : {}) };
        return json({ ok: true, action, actions: [action], modelResponse: { ok: true, message: 'First-party draft only.' } });
      }
      if (body.name === 'lookupMeetingAvailability') {
        const timezone = 'America/Toronto';
        const firstStart = Math.ceil((Date.now() + 48 * 3_600_000) / 60_000) * 60_000;
        mockAvailabilitySlots.splice(0, mockAvailabilitySlots.length,
          ...[firstStart, firstStart + 3_600_000].map((startUtc) => ({
            startUtc, endUtc: startUtc + 20 * 60_000, timezone, localTime: new Intl.DateTimeFormat('en-CA', {
              year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timezone
            }).format(startUtc), localEndTime: new Intl.DateTimeFormat('en-CA', {
              year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timezone
            }).format(startUtc + 20 * 60_000)
          })));
        const action = { type: 'receptionistAvailability', timezone, durationMinutes: 20, meet: true, suspended: false, slots: mockAvailabilitySlots };
        return json({ ok: true, action, actions: [action], modelResponse: { ok: true, slots: mockAvailabilitySlots.map(({ startUtc, localTime, timezone }) => ({ startUtc, localTime, timezone })) } });
      }
      if (body.name === 'selectMeetingSlot') {
        const slot = mockAvailabilitySlots.find(({ startUtc }) => startUtc === body.args?.startUtc);
        if (!slot) return json({ ok: false, error: { code: 'SLOT_UNAVAILABLE' }, modelResponse: { ok: false, error: 'SLOT_UNAVAILABLE' } }, 200);
        const action = { type: 'receptionistSlotSelection', slot, durationMinutes: 20, meet: true };
        return json({ ok: true, action, actions: [action], modelResponse: { ok: true, message: 'Selected; not reserved.' } });
      }
      if (body.name === 'presentPortfolio') return json({ ok: true,
        action: { type: 'presentationTourStart', scope: body.args?.scope || 'all' },
        modelResponse: { ok: true, content: 'Portfolio tour started.' } });
      if (body.name === 'getCurrentView') {
        await new Promise((resolve) => { lateTool = resolve; toolStarted.resolve(); });
        await json({ ok: true, modelResponse: {} });
        completeLateTool.resolve();
        return;
      }
      return json({ ok: false, error: { code: 'TOOL_NOT_ALLOWED' }, modelResponse: { ok: false, error: 'TOOL_NOT_ALLOWED' } }, 403);
    }
    if (pathname === '/api/contact/availability' || pathname === '/api/crm/availability') return json({ timezone: 'America/Toronto', durationMinutes: 20, meet: true, suspended: false, slots: mockAvailabilitySlots });
    if (pathname === '/api/contact/confirmations' || pathname === '/api/crm/confirmations') {
      receptionistWrites++;
      return json({ confirmationToken: 'a'.repeat(64), expiresAt: Date.now() + 5 * 60_000, action: body.action, details: body.details, timezone: 'America/Toronto', durationMinutes: 20, meet: true });
    }
    if (pathname === '/api/contact/confirmations/revoke' || pathname === '/api/crm/confirmations/revoke') return json({ revoked: true });
    if (pathname === '/api/contact/actions' || pathname === '/api/crm/actions') {
      receptionistWrites++;
      receptionistActionCalls++;
      if (body.action === 'booking') {
        const appointment = { id: 'mock-booking-id-0001', startUtc: body.details.startUtc, endUtc: body.details.endUtc, timezone: 'America/Toronto', revision: 1, status: 'confirmed', meetLink: 'https://meet.google.com/abc-defg-hij' };
        mockAppointments.push(appointment);
        return json({ status: 'done', appointmentId: appointment.id });
      }
      return json({ status: 'done', inquiryId: 'mock-inquiry-id-0001' });
    }
    if (pathname === '/api/contact/appointments' || pathname === '/api/crm/appointments') return json({ appointments: mockAppointments });
    if (pathname.startsWith('/api/crm/')) return json({ error: { code: 'MOCK_UNAVAILABLE' } }, 503);
    if (pathname === '/api/live/diagnostic') return json({ ok: true });
    unexpectedRequests.push(pathname);
    return json({}, 404);
  });

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (/WebSocket is already in CLOSING or CLOSED|NourOS state subscriber failed|Nupa companion could not start/.test(message.text())) errors.push(message.text());
  });
  const dock = page.locator('#ainourPill');
  const panel = page.locator('#ainourPanel');
  const thread = page.locator('#ainourThread');
  const input = page.locator('#ainourInput');
  const mic = page.locator('[data-ainour="mode-voice"]');
  const send = page.locator('#ainourSend');
  const toggle = dock.locator('[data-ainour="mode-text"]');
  const end = dock.locator('[data-ainour="end-live"]');
  const visible = (locator) => locator.waitFor({ state: 'visible' });
  const hidden = (locator) => locator.waitFor({ state: 'hidden' });
  const dockState = (name, value) => visible(page.locator(`#ainourPill[data-${name}="${value}"]`));
  const capture = (name) => page.screenshot({ path: `${output}/${name}.jpg`, quality: 88, animations: 'disabled' });
  const wait = (condition) => page.waitForFunction(condition);
  const nextSocket = () => withTimeout(socketReady.promise, 'Mock gateway did not connect');
  const drag = async (handle, x, y) => {
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 10 });
    await page.mouse.up();
  };

  await page.goto(`${portfolio}/`);
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en',
    'Stale French local-storage values must not override the English default');
  await page.locator('[data-explore="independent"]').click();
  await page.waitForFunction(() => typeof window.NourOS?.getPresentationState === 'function');
  await visible(input).catch((error) => {
    throw new Error(`${error.message}; browser diagnostics: ${errors.join(' | ')}`);
  });
  await visible(mic);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.ainourLocale), 'en',
    'Nupa should initialize from the English site default');
  await hidden(send);
  assert.equal(await input.getAttribute('placeholder'), 'Ask anything…');
  assert.equal(await page.locator('.scene img').getAttribute('src'), 'assets/scenes/alpine-optimized.webp');
  assert.equal(await page.locator('.tb-mark, #utilityReadout, [data-scene-dot]').count(), 0);
  assert.equal(await page.locator('#readViewBtn, .mobile-navigation [data-nav="reading"], .intro-language-toggle').count(), 0);
  assert.equal(await page.locator('.swipe-hint').count(), 0);
  assert.equal(await page.locator('#quickMinimalToggle, #utilityDock').count(), 0);
  assert.ok(await page.locator('#cardDots .card-dot').count() > 0, 'Card navigation dots should remain');
  assert.match(await page.locator('#greetingText').innerText(), /^Good (morning|afternoon|evening),$/);
  const me = page.locator('.os-card[data-type="profile"]');
  assert.match(await me.innerText(), /I’m Nour Chkair/);
  assert.deepEqual((await me.locator('.profile-action').allTextContents()).map((text) => text.trim().replace(/\s+/g, ' ')),
    ['Explore About ↗', 'Explore My Journey ↗']);
  assert.ok(await me.locator('.profile-action').evaluateAll((actions) =>
    actions.length === 2 && actions.every((action) => {
      const box = action.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(action).visibility !== 'hidden';
    })), 'The desktop Me card should show its About and Journey actions');
  assert.doesNotMatch(await me.innerText(), /\$400K|coached|commercial strategy/i);
  assert.equal(await me.locator('details[lang="fr"]').count(), 0,
    'The profile card should not expose a section-specific French disclosure');
  await wait(() => !document.body.classList.contains('intro-reveal'));
  const collapsedGlass = await dock.evaluate(element => {
    const style=getComputedStyle(element);
    return { backgroundColor:style.backgroundColor, backgroundImage:style.backgroundImage, backdropFilter:style.backdropFilter };
  });
  const consentGlass = await page.locator('#ainourConsent .ainour-consent-modal').evaluate(element => {
    const style=getComputedStyle(element);
    return { backgroundColor:style.backgroundColor, backgroundImage:style.backgroundImage, backdropFilter:style.backdropFilter };
  });
  assert.deepEqual(collapsedGlass,consentGlass,
    'Nupa’s glass surface should use the consent panel’s transparent color and blur');
  await capture('01-home-idle');

  await input.fill('   ');
  await visible(mic);
  await hidden(send);
  await input.fill('Tell me about Safiy.');
  await dockState('compose', 'typing');
  await visible(send);
  await hidden(mic);
  await input.press('Enter');
  await visible(page.locator('#ainourConsent'));
  assert.equal(chatSessions.length, 0);
  await page.locator('#ainourConsentDismiss').click();
  assert.equal(await input.inputValue(), 'Tell me about Safiy.');
  await input.press('Enter');
  const originalComposer = await input.elementHandle();
  await page.locator('#ainourConsentBtn').click();
  const betaKey = page.locator('#ainourKey');
  await visible(page.locator('#ainourBody'));
  await hidden(betaKey);
  await input.press('Enter');
  await visible(thread.locator('.ainour-thinking'));
  assert.equal(await originalComposer.evaluate((element) =>
    element === document.querySelector('#ainourInput') && element.closest('#ainourPill').contains(document.querySelector('#ainourPanel'))), true);
  assert.equal(await panel.locator('[data-ainour="expand"], [data-ainour="locale"], .ainour-orb').count(), 0);
  await visible(panel.getByText('Viewing', { exact: false }));
  assert.equal(await panel.locator('#ainourReset + [data-ainour="minimize"]').count(), 1);
  await input.focus();
  const expandedGlass = await dock.evaluate(element => {
    const style=getComputedStyle(element);
    return { backgroundColor:style.backgroundColor, backgroundImage:style.backgroundImage, backdropFilter:style.backdropFilter };
  });
  assert.deepEqual(expandedGlass,collapsedGlass,
    'Expanding Nupa should preserve the pill’s translucent glass color and blur');
  assert.ok(Number(await dock.evaluate(element => getComputedStyle(element).zIndex))>340,
    'The expanded Nupa panel should layer above the presentation and page content');
  assert.equal(await input.evaluate(element => getComputedStyle(element).boxShadow),'none',
    'The focused Nupa composer should not show a white underline');
  await capture('02-text-thinking');
  assert.equal(await input.inputValue(), 'Tell me about Safiy.');
  await input.fill('Unfinished follow-up');
  await page.evaluate(() => { location.hash = '#/me'; });
  await wait(() => window.NourOS?.getStatus().route === '/me');
  releaseChat();
  await visible(thread.getByText('The conversation stays available as you explore the portfolio.'));
  assert.equal(await page.evaluate(() => window.NourOS.getStatus().route), '/me', errors.join(' | '));
  await page.evaluate(() => { location.hash = '#/home'; });
  await wait(() => window.NourOS?.getStatus().route === '/home');
  assert.equal(await input.inputValue(), 'Unfinished follow-up');
  await panel.locator('[data-ainour="minimize"]').click();
  await hidden(panel);
  assert.equal(await input.inputValue(), 'Unfinished follow-up');
  await visible(toggle);
  await toggle.press('Enter');
  await visible(thread.getByText('Tell me about Safiy.'));
  assert.equal(await input.inputValue(), 'Unfinished follow-up');

  await wait(() => !document.querySelector('#ainourPill').getAnimations().length);
  const standard = await dock.boundingBox();
  await drag(panel.locator('[data-move-handle]'), 0, 0);
  let box = await dock.boundingBox();
  assert.ok(box.x >= 11 && box.x < standard.x && box.y >= 11 && box.y < standard.y);
  const moved = { ...box };
  await panel.locator('[data-move-handle]').press('ArrowRight');
  box = await dock.boundingBox();
  assert.ok(box.x > moved.x);
  await drag(panel.locator('[data-resize-handle]'), 1439, 899);
  box = await dock.boundingBox();
  assert.ok(box.width > standard.width && box.width <= 721);
  assert.ok(box.x >= 11 && box.y >= 11 && box.x + box.width <= 1429 && box.y + box.height <= 886);
  await panel.locator('[data-resize-handle]').press('ArrowLeft');
  assert.ok((await dock.boundingBox()).width < box.width);
  await page.locator('#NavContact').click();
  assert.equal(await input.inputValue(), 'Unfinished follow-up');
  await visible(thread.getByText('Tell me about Safiy.'));
  await capture('02b-moved-conversation');
  await page.setViewportSize({ width: 1024, height: 700 });
  await wait(() => {
    const bounds = document.querySelector('#ainourPill').getBoundingClientRect();
    return bounds.left >= 11 && bounds.top >= 11 && bounds.right <= 1013 && bounds.bottom <= 689;
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await panel.locator('[data-ainour="minimize"]').click();
  await hidden(panel);
  await wait(() => !document.querySelector('#ainourPill').getAnimations().length);
  const contactDock = await dock.boundingBox();
  assert.ok(Math.abs(contactDock.x + contactDock.width / 2 - 720) < 1);
  await page.locator('#contactClose').click();

  await input.fill('');
  await visible(mic).catch(async (error) => {
    const state = await page.evaluate(() => ({ input: document.querySelector('#ainourInput')?.value,
      compose: document.querySelector('#ainourPill')?.dataset.compose, voiceState: document.querySelector('#ainourPill')?.dataset.state,
      micHidden: document.querySelector('[data-ainour="mode-voice"]')?.hidden, liveEnabled: document.querySelector('[data-ainour="mode-voice"]')?.disabled,
      panelHidden: document.querySelector('#ainourPanel')?.hidden }));
    throw new Error(`Clearing the composer did not restore the voice control: ${JSON.stringify(state)}; ${error.message}`);
  });
  assert.ok(await page.locator('#ainourMicCopy').evaluate(element => element.classList.contains('sr-only')));
  assert.match(await page.locator('#ainourMicCopy').textContent(), /sends your microphone audio to Google Gemini/i);
  assert.equal(await mic.getAttribute('aria-describedby'), 'ainourMicCopy');
  assert.equal(await page.evaluate(() => window.testMicTracks.length), 0);
  capacityOnce = true;
  const ticketsBeforeCancel = ticketSessions.length;
  await mic.click();
  await visible(dock.getByText('Reconnecting…'));
  await visible(end);
  await end.click();
  await page.waitForTimeout(3000);
  assert.equal(ticketSessions.length, ticketsBeforeCancel,
    'Cancelling a capacity retry must not request another gateway ticket');
  assert.equal(await page.evaluate(() => window.testMicTracks.at(-1)?.readyState), 'ended',
    'Cancelling a capacity retry must stop the microphone track');
  const firstSocket = nextSocket();
  await mic.click();
  await dockState('state', 'connecting');
  await hidden(panel);
  await wait(() => window.testMicTracks.length === 1);
  await firstSocket;
  sendAllowance();
  sendFrame({ gateway: { typedTurns: 1 } });
  sendFrame({ setupComplete: {} });
  await dockState('state', 'listening');
  await visible(dock.getByText('Listening', { exact: true }));
  await hidden(panel);
  assert.equal(await page.locator('#ainourVoiceAllowance').count(), 0,
    'Voice mode should not show a countdown');
  assert.equal(ticketSessions[0], chatSessions[0]);

  // Two speech bursts separated by a local endpoint are still one provider
  // turn. Neither burst should fence the reply when no assistant output began.
  sendFrame({ gateway: { automaticEndpointing: 1 } });
  const scheduledBeforePause = await page.evaluate(() => window.scheduledVoice);
  const playMicBurst = (calibration) => page.evaluate(async (calibration) => {
    const input = window.testMicPort || window.testMicProcessor;
    const handler = window.testMicPort ? 'onmessage' : 'onaudioprocess';
    const receive = input[handler];
    input[handler] = null;
    const feed = async (levels) => {
      for (const level of levels) {
        const event = window.testMicPort
          ? { data: { type: 'samples', buffer: new Int16Array(320).fill(level).buffer } }
          : { inputBuffer: { getChannelData: () => new Float32Array(input.context.sampleRate / 50).fill(level / 32768) } };
        receive(event);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    };
    try {
      if (calibration) await feed(Array(20).fill(0));
      await feed([1700, 3800, 2100, 4500, 2400, 3300, ...Array(25).fill(0)]);
    } finally {
      input[handler] = receive;
    }
  }, calibration);
  await playMicBurst(true);
  await dockState('state', 'processing');
  await visible(dock.getByText('Preparing a reply…', { exact: true }));
  sendFrame({ serverContent: { inputTranscription: { text: 'I lead HR at an AI automation consultancy. ' } } });
  await playMicBurst(false);
  await withTimeout(pausedSpeechEnds.promise, 'Gateway did not receive two speech-end signals in the same turn');
  await dockState('state', 'processing');
  sendFrame({ nupaTurn: 0, serverContent: {
    inputTranscription: { text: 'I want to learn more about Nour’s experience.' },
    outputTranscription: { text: 'Which experience matters most for this role?' },
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.alloc(9600).toString('base64') } }] },
    turnComplete: true
  } });
  await page.waitForFunction((baseline) => window.scheduledVoice === baseline + 1, scheduledBeforePause);
  await dockState('state', 'listening');

  toolAcknowledged = Promise.withResolvers();
  sendFrame({ toolCall: { functionCalls: [{ id: 'voice-inquiry-draft', name: 'offerInquiryWorkflow', args: {
    summary: 'I would like to discuss an AI consulting project.'
  } }] } });
  await withTimeout(toolAcknowledged.promise, 'Voice inquiry workflow did not return a first-party draft');
  await visible(page.locator('#contactReceptionist'));
  await visible(page.locator('#contactReceptionist input[name="fullName"]'));
  assert.equal(await page.locator('#contactReceptionist input[name="fullName"]').inputValue(), '');
  assert.equal(await page.locator('#contactReceptionist input[name="email"]').inputValue(), '');
  assert.equal(await page.locator('#contactReceptionist input[type="checkbox"]').count(), 0,
    'The visitor flow should not add unnecessary consent checkboxes');
  await visible(page.locator('#contactReceptionist').getByRole('button', { name: 'Send inquiry' }));
  assert.equal(await page.evaluate(() => sessionStorage.getItem('ainour:receptionist-task')), null,
    'Unsubmitted contact details must not be persisted');
  assert.equal(receptionistWrites, 0, 'A conversation tool must not submit an inquiry');
  await page.locator('#contactReceptionist input[name="fullName"]').fill('Synthetic Visitor');
  await page.locator('#contactReceptionist input[name="email"]').fill('visitor@example.invalid');
  await page.locator('#contactReceptionist input[name="organization"]').fill('Mock Studio');
  await page.locator('#contactReceptionist select[name="inquiryType"]').selectOption('consulting');
  await page.locator('#contactReceptionist textarea[name="summary"]').fill('We would like to discuss an AI consulting project.');
  await page.locator('#contactReceptionist').getByRole('button', { name: 'Send inquiry' }).click();
  await visible(page.getByText('Your inquiry has been received.', { exact: true }));
  assert.equal(receptionistActionCalls, 1, 'The single first-party Send inquiry action should submit once');
  await capture('03-voice-receptionist-inquiry-draft');
  await page.locator('#contactReceptionist').getByRole('button', { name: 'Done' }).click();
  await hidden(page.locator('#contactReceptionist'));

  toolAcknowledged = Promise.withResolvers();
  sendFrame({ toolCall: { functionCalls: [{ id: 'voice-availability', name: 'lookupMeetingAvailability', args: {
    fromUtc: Date.now(), toUtc: Date.now() + 7 * 86_400_000
  } }] } });
  await withTimeout(toolAcknowledged.promise, 'Voice availability lookup did not return');
  await visible(page.locator('#contactReceptionist .ainour-receptionist-slot-list'));
  assert.equal(await page.locator('#contactReceptionist input[name="receptionist-slot"]').count(), 2);
  assert.equal(await page.locator('#contactReceptionist input[name="fullName"]').count(), 0,
    'Availability must be shown before the booking form collects personal details');
  await capture('04-voice-receptionist-verified-slots');
  const selectedStart = mockAvailabilitySlots[1].startUtc;
  toolAcknowledged = Promise.withResolvers();
  sendFrame({ toolCall: { functionCalls: [{ id: 'voice-select-slot', name: 'selectMeetingSlot', args: { startUtc: selectedStart } }] } });
  await withTimeout(toolAcknowledged.promise, 'Verified spoken slot selection did not return');
  await visible(page.locator('#contactReceptionist input[name="fullName"]'));
  assert.equal(await page.locator('#contactReceptionist input[name="receptionist-slot"]').count(), 0,
    'A spoken slot selection should advance directly to the guided contact field');
  assert.equal(receptionistActionCalls, 1, 'Availability and slot selection must not submit a booking');
  await capture('04a-voice-receptionist-guided-name');
  assert.equal(await page.locator('#contactReceptionist input[name="email"]').count(), 0,
    'Guided booking should ask for one field at a time');
  await page.locator('#contactReceptionist input[name="fullName"]').fill('Booked Synthetic Visitor');
  await page.locator('#contactReceptionist').getByRole('button', { name: 'Continue' }).click();
  await visible(page.locator('#contactReceptionist input[name="email"]'));
  toolAcknowledged = Promise.withResolvers();
  sendFrame({ toolCall: { functionCalls: [{ id: 'booking-email', name: 'updateBookingField', args: {
    field: 'email', value: 'voice@example.invalid'
  } }] } });
  await withTimeout(toolAcknowledged.promise, 'Booking field update was not acknowledged');
  await visible(page.locator('#contactReceptionist input[name="organization"]'));
  await page.locator('#contactReceptionist').getByRole('button', { name: 'Back' }).click();
  await visible(page.locator('#contactReceptionist input[name="email"]'));
  assert.equal(await page.locator('#contactReceptionist input[name="email"]').inputValue(), 'voice@example.invalid',
    'The visible booking field should accept the voice value');
  await page.locator('#contactReceptionist input[name="email"]').fill('booked@example.invalid');
  toolAcknowledged = Promise.withResolvers();
  sendFrame({ toolCall: { functionCalls: [{ id: 'booking-email-stale', name: 'updateBookingField', args: {
    field: 'email', value: 'late@example.invalid'
  } }] } });
  await withTimeout(toolAcknowledged.promise, 'Stale booking field update was not acknowledged');
  assert.equal(await page.locator('#contactReceptionist input[name="email"]').inputValue(), 'booked@example.invalid',
    'A late tool update must not overwrite a visitor correction');
  await page.locator('#contactReceptionist').getByRole('button', { name: 'Continue' }).click();
  await visible(page.locator('#contactReceptionist input[name="organization"]'));
  assert.equal(await page.locator('#contactReceptionist').getByRole('button', { name: 'Not now' }).count(), 0,
    'The Let’s Chat form should not offer a dismiss action');
  assert.equal(await page.locator('#contactReceptionist').getByRole('button', { name: 'Skip' }).count(), 0,
    'The optional company field should advance with Continue and offer no separate Skip action');
  await visible(page.locator('#contactReceptionist').getByRole('button', { name: 'Back' }));
  await visible(page.locator('#contactReceptionist').getByRole('button', { name: 'Change time' }));
  await page.locator('#contactReceptionist input[name="organization"]').fill('Mock Booking Studio');
  await page.locator('#contactReceptionist').getByRole('button', { name: 'Confirm booking' }).click();
  await visible(page.getByText('Your meeting is confirmed.'));
  assert.equal(receptionistActionCalls, 2, 'Only the explicit Confirm booking action should submit the booking');
  const bookingCopy = await page.locator('#contactReceptionist').innerText();
  assert.match(bookingCopy, /Reference\s+mock-booking-id-0001/,
    'The confirmed visitor workflow should show the reference added in the Phase 6 contact refinement');
  assert.doesNotMatch(bookingCopy, /mock-inquiry-id|revision|owner credential/i,
    'Visitor-facing booking status must not expose inquiry IDs, revision details or owner credentials');
  await capture('04b-voice-receptionist-booking-confirmed');
  await page.locator('#contactReceptionist').getByRole('button', { name: 'Done' }).click();
  await hidden(page.locator('#contactReceptionist'));
  await hidden(page.locator('#contactReceptionist'));

  sendFrame({ serverContent: { inputTranscription: { text: 'Je souhaite contacter Nour pour un projet professionnel. Mon nom est Élodie Martin et je travaille chez Atelier Synthétique.' } } });
  toolAcknowledged = Promise.withResolvers();
  sendFrame({ toolCall: { functionCalls: [{ id: 'voice-inquiry-french', name: 'offerInquiryWorkflow', args: {
    fullName: 'Élodie Martin', email: 'elodie@example.invalid', organization: 'Atelier Synthétique',
    summary: 'Nous voudrions discuter d’une collaboration avec Nour.', inquiryType: 'partnership'
  } }] } });
  await withTimeout(toolAcknowledged.promise, 'French voice inquiry workflow did not return');
  const inquiryName = page.locator('#contactReceptionist label').filter({ hasText: 'Full name' });
  await visible(inquiryName);
  assert.equal(await page.locator('#contactReceptionist input[name="fullName"]').inputValue(), 'Élodie Martin');
  assert.equal(await page.locator('#contactReceptionist input[name="email"]').inputValue(), 'elodie@example.invalid');
  assert.equal(await page.locator('#contactReceptionist input[type="checkbox"]').count(), 0);
  await visible(page.locator('#contactReceptionist').getByText('Check every character.'));
  await visible(page.locator('#contactReceptionist').getByRole('button', { name: 'Send inquiry' }));
  assert.equal(receptionistActionCalls, 2, 'Opening a French AI-prefilled inquiry must not submit it');
  await capture('03b-voice-receptionist-french-draft');
  await page.locator('#contactReceptionist [data-receptionist="dismiss"]').first().click();
  await hidden(page.locator('#contactReceptionist'));
  await hidden(panel);

  await mic.click();
  await dockState('muted', 'true');
  assert.equal(await page.evaluate(() => window.testMicTracks.at(-1).enabled), false);
  await mic.click();
  await dockState('muted', 'false');
  await input.fill('Can I type while you listen?');
  await visible(mic);
  await visible(send);
  await input.press('Enter');
  await hidden(panel);
  await toggle.click();
  await visible(thread.getByText('Can I type while you listen?'));
  await visible(thread.getByText('Yes. Text and voice share this conversation.'));
  assert.equal(chatSessions.length, 1, 'Typed Live turn must not also call the HTTP text model');
  assert.equal(await thread.getByText('Yes. Text and voice share this conversation.').count(), 1);
  await input.fill('Cancel this typed Live response.');
  await input.press('Enter');
  await visible(page.getByRole('button', { name: 'Stop response' }));
  await page.getByRole('button', { name: 'Stop response' }).click();
  await withTimeout(typedCancelSeen.promise, 'Stopping typed Live text did not send a typedCancel frame');
  await visible(thread.getByText('Response stopped. Your draft is still here.'));
  assert.equal(await input.inputValue(), 'Cancel this typed Live response.');
  assert.equal(await thread.getByText('Cancel this typed Live response.').count(), 1);
  assert.equal(chatSessions.length, 1, 'Cancelled typed Live text must not fall back to HTTP chat');
  await input.fill('');
  await panel.locator('[data-ainour="minimize"]').click();
  await hidden(panel);

  const evidencePcm = Buffer.alloc(4800).toString('base64');
  sendFrame({ serverContent: { inputTranscription: { text: 'Quelle expérience Nour a-t-il en vente ?' } } });
  sendFrame({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: evidencePcm } }] } } });
  await wait(() => window.NourOS?.getStatus().route === '/journey/sales');
  sendFrame({ serverContent: { turnComplete: true } });
  await dockState('state', 'listening');

  sendFrame({ serverContent: { inputTranscription: { text: 'Can you walk me through your portfolio?' } } });
  sendFrame({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: evidencePcm } }] } } });
  await wait(() => window.NourOS?.getStatus().route === '/me');
  sendFrame({ serverContent: { turnComplete: true } });
  assert.match(await withTimeout(portfolioOpeningPrompt.promise, 'Autonomous tour did not request its opening narration').catch(async (error) => {
    const status = await page.evaluate(() => ({
      view: window.NourOS?.getStatus(), target: window.NourOS?.getPresentationTarget('section:me'),
      presentation: window.NourOS?.getPresentationState(), dock: document.getElementById('ainourPill')?.dataset.presentation
    }));
    throw new Error(`${error.message}: ${JSON.stringify(status)}; ${errors.join(' | ')}`);
  }),
    /^\[Portfolio presentation segment 1\/\d+: Nour’s background\][\s\S]+interactive tour of Nour’s portfolio/);
  const scheduledBeforeNarration = await page.evaluate(() => window.voiceAudioSchedule.length);
  sendFrame({ serverContent: {
    outputTranscription: { text: 'Nour studies political science and economics. He works across sales, business systems, and applied AI.' },
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.alloc(96_000).toString('base64') } }] },
    turnComplete: true
  } });
  assert.equal(await page.evaluate(() => window.voiceAudioSchedule.length), scheduledBeforeNarration + 1);
  await visible(page.locator('.ai-text-highlight').first());
  assert.equal(await page.locator('.ai-pres-cursor:not([hidden]) .ai-pres-pointer').count(), 0,
    'Text narration should not move the AI cursor');
  await page.waitForFunction(() => {
    const match = [...document.querySelectorAll('#aboutMeContent p')]
      .flatMap((p) => [...p.childNodes]).find((node) => node.textContent.includes('sales, business systems and applied AI'));
    if (!match) return false;
    const text = 'sales, business systems and applied AI';
    const index = match.textContent.indexOf(text);
    const range = document.createRange();
    range.setStart(match, index);
    range.setEnd(match, index + text.length);
    const first = range.getClientRects()[0];
    return first && [...document.querySelectorAll('.ai-text-highlight')].some((mark) => {
      const rect = mark.getBoundingClientRect();
      return Math.abs(rect.left + 3 - first.left) < 2 && Math.abs(rect.top + 2 - first.top) < 2;
    });
  });
  assert.match(await withTimeout(portfolioAutoPrompt.promise, 'Autonomous tour did not advance after its opening audio turn'),
    /^\[Portfolio presentation segment 2\/\d+: How Nour thinks\][\s\S]+Do not add another question in this segment/);
  await wait(() => window.NourOS?.getStatus().route === '/me/brain');
  sendFrame({ serverContent: {
    outputTranscription: { text: 'Nour looks at incentives and second-order effects.' },
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.alloc(48_000).toString('base64') } }] }
  } });
  await visible(page.locator('.ai-text-highlight').first());
  await page.evaluate(() => {
    const heading = document.querySelector('#meThinkTitle');
    const passage = document.createRange();
    passage.selectNodeContents(heading);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(passage);
  });
  await wait(() => window.getSelection()?.toString().length > 0);
  const brainHeading = await page.locator('#meThinkTitle').boundingBox();
  await page.mouse.move(brainHeading.x + 20, brainHeading.y + 10);
  await page.mouse.wheel(0, 20);
  assert.equal(await page.locator('.ai-pres-layer').evaluate((layer) => getComputedStyle(layer).pointerEvents), 'none');
  await visible(page.locator('.ai-text-highlight').first());
  await page.waitForTimeout(80);
  assert.equal(await page.locator('.ai-pres-cursor:not([hidden]) .ai-pres-pointer').count(), 0,
    'Text highlights should fade in place without moving the AI cursor');
  await dockState('presentation', 'running');
  const pause = dock.locator('[data-ainour="presentation-pause"]');
  const resume = dock.locator('[data-ainour="presentation-resume"]');
  assert.equal(await page.locator('[data-presentation-control]').count(), 0);
  assert.equal(await pause.evaluate((button) => button.nextElementSibling?.dataset.ainour), 'presentation-resume');
  assert.equal(await pause.evaluate((button) =>
    button.nextElementSibling?.nextElementSibling?.dataset.ainour), 'end-live');
  await pause.click();
  await dockState('presentation', 'paused');
  await visible(dock.getByText(/Tour paused/));
  sendFrame({ serverContent: { turnComplete: true } });

  const routeBeforeActiveTourTool = await page.evaluate(() => window.NourOS?.getStatus().route);
  toolAcknowledged = Promise.withResolvers();
  sendFrame({ toolCall: { functionCalls: [{ id: 'mock-tool', name: 'presentPortfolio', args: { scope: 'all' } }] } });
  await withTimeout(toolAcknowledged.promise, 'Gateway did not receive the tool response');
  assert.equal(await page.evaluate(() => window.NourOS?.getStatus().route), routeBeforeActiveTourTool,
    'A portfolio tool call during an active tour must not restart or replace it');
  await dockState('presentation', 'paused');
  assert.equal(await resume.getAttribute('aria-label'), 'Resume presentation');
  assert.equal(await page.evaluate(() => window.testMicTracks.at(-1).readyState), 'live');
  assert.equal(ends, 0);
  await capture('03-voice-paused');
  sendFrame({ serverContent: { turnComplete: true } });
  await resume.click();
  await withTimeout(resumeBusy.promise, 'Mock gateway did not report a busy turn');
  await visible(dock.getByText('Resume pending…'));
  assert.notEqual(await dock.getAttribute('data-state'), 'processing');
  assert.match(await withTimeout(resumeReceived.promise, 'Gateway did not receive the resume prompt'), /^\[Portfolio presentation segment \d+\/\d+:/);
  await dockState('state', 'processing');
  const audio = Buffer.alloc(24_000 * 2).toString('base64');
  const outputFrame = { serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: audio } }] } } };
  sendFrame(outputFrame);
  await dockState('state', 'speaking');
  const scheduled = await page.evaluate(() => window.scheduledVoice);
  sendFrame({ serverContent: { interrupted: true } });
  sendFrame(outputFrame);
  sendFrame({ serverContent: { turnComplete: true } });
  await dockState('state', 'listening');
  assert.equal(await page.evaluate(() => window.scheduledVoice), scheduled);
  sendFrame({ serverContent: {
    outputTranscription: { text: 'The presentation is ready to continue.' },
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: audio } }] },
    turnComplete: true
  } });
  await dockState('state', 'speaking');
  assert.equal(await page.evaluate(() => window.scheduledVoice), scheduled + 1);
  await capture('04-voice-speaking');
  await withTimeout(portfolioAutoPrompt.promise, 'Portfolio tour did not advance after its completed audio turn');
  await wait(() => window.NourOS?.getStatus().route === '/me/brain');
  sendFrame(outputFrame);
  sendFrame({ serverContent: { turnComplete: true } });
  await withTimeout(portfolioSegment3Prompt.promise, 'Portfolio tour did not advance to its third segment');
  sendFrame(outputFrame);
  sendFrame({ serverContent: { turnComplete: true } });
  const checkInPrompt = await withTimeout(portfolioCheckInPrompt.promise, 'Portfolio tour did not reach its profile check-in');
  assert.match(checkInPrompt, /Then stop and listen/);
  assert.match(checkInPrompt, /background make sense|clarify one part/);
  await page.locator('#aboutNavProjects').click();
  await wait(() => window.NourOS?.getStatus().route === '/projects');
  await wait(() => window.NourOS?.getPresentationState()?.effects?.cursor === 'section:projects');
  await dockState('presentation', 'running');
  sendFrame(outputFrame);
  sendFrame({ serverContent: { turnComplete: true } });
  await visible(dock.getByRole('button', { name: 'Continue tour' }));
  let advancedWhileBrowsing = false;
  portfolioBrowsingPrompt.promise.then(() => { advancedWhileBrowsing = true; });
  // Let the normal 12-second passive check-in expire while the visitor browses.
  await page.waitForTimeout(12_500);
  assert.equal(advancedWhileBrowsing, false);
  assert.equal(await page.evaluate(() => window.NourOS.getStatus().route), '/projects');
  await resume.click();
  assert.match(await withTimeout(portfolioBrowsingPrompt.promise, 'Continue tour did not advance the tour'), /interface manages the visual cue/);
  await visible(end);
  assert.equal(ends, 0);
  await end.click();
  await hidden(end);
  assert.equal(ends, 1);
  assert.equal(await page.evaluate(() => window.testMicTracks.at(-1).readyState), 'ended');

  // The gateway's typed reason takes priority over a normal WebSocket close.
  socketReady = Promise.withResolvers();
  await mic.click();
  await nextSocket();
  sendAllowance();
  sendFrame({ setupComplete: {} });
  await dockState('state', 'listening');
  socketReady = Promise.withResolvers();
  const recovered = nextSocket();
  sendAllowance({ ended: true, code: 'PROVIDER_CLOSE' });
  gateway.close({ code: 1000, reason: 'Session ended' });
  await dockState('state', 'reconnecting');
  await recovered;
  sendAllowance();
  sendFrame({ setupComplete: {} });
  await dockState('state', 'listening');
  sendAllowance({ ended: true, code: 'PROVIDER_CLOSE' });
  gateway.close({ code: 1000, reason: 'Session ended' });
  await dockState('state', 'error');
  await hidden(end);
  assert.equal(ticketSessions.length, 3);

  socketReady = Promise.withResolvers();
  await mic.click();
  await nextSocket();
  await dockState('state', 'connecting');
  await end.click();
  await hidden(end);
  assert.equal(await page.evaluate(() => window.testMicTracks.at(-1).readyState), 'ended');

  // Permission may resolve after End, even before the server sees a ticket.
  await page.evaluate(() => { window.holdMic = true; });
  await mic.click();
  await wait(() => Boolean(window.releaseMic));
  await end.click();
  await hidden(end);
  await page.evaluate(() => { window.holdMic = false; window.releaseMic(); window.releaseMic = null; });
  await wait(() => window.testMicTracks.at(-1).readyState === 'ended');
  assert.equal(ticketSessions.length, 4);

  gateway = null;
  socketReady = Promise.withResolvers();
  const secondSocket = nextSocket();
  await mic.click();
  await dockState('state', 'connecting');
  await secondSocket;
  sendAllowance();
  sendFrame({ setupComplete: {} });
  await dockState('state', 'listening');
  assert.deepEqual(ticketSessions, Array(5).fill(chatSessions[0]));
  completeLateTool = Promise.withResolvers();
  sendFrame({ toolCall: { functionCalls: [{ id: 'late-tool', name: 'getCurrentView' }] } });
  await withTimeout(toolStarted.promise, 'Mock late tool did not start');
  sendFrame({ toolCallCancellation: { ids: ['late-tool'] } });
  remainingMs = 0;
  sendAllowance({ ended: true, code: 'VOICE_ALLOWANCE_EXHAUSTED' });
  await dockState('allowance', 'exhausted');
  lateTool();
  await completeLateTool.promise;
  gateway.close({ code: 1000, reason: 'allowance exhausted' });
  await dockState('allowance', 'exhausted');
  await hidden(end);
  assert.equal(await dock.locator('#ainourPillLabel').innerText(), 'Voice time used');
  assert.equal(await mic.isDisabled(), true);
  assert.equal(await page.evaluate(() => window.testMicTracks.at(-1).readyState), 'ended');
  await capture('05-voice-exhausted');

  failChat = true;
  await input.fill('Is text still available?');
  await input.press('Enter');
  const notice = thread.locator('.ainour-notice');
  await visible(notice);
  assert.equal(await input.inputValue(), 'Is text still available?');
  assert.equal(await thread.getByText('Is text still available?').count(), 0);
  await panel.locator('[data-ainour="minimize"]').click();
  await visible(page.locator('#ainourDockNotice'));
  await hidden(page.locator('#ainourDockNotice'));
  await toggle.click();
  await visible(panel);
  assert.equal(await input.inputValue(), 'Is text still available?');
  failChat = false;
  await page.clock.setFixedTime(new Date(Date.now() + 61_000));
  await input.press('Enter');
  await visible(thread.getByText('Is text still available?'));
  await wait(() => document.querySelector('#ainourPill').dataset.compose === 'idle');
  assert.equal(await input.inputValue(), '');
  assert.equal(await thread.getByText('Is text still available?').count(), 1);
  await input.fill('Explain Dispatch cancellation fixture.');
  await input.press('Enter');
  await withTimeout(cancelRequestStarted.promise, 'Cancellation request did not start');
  await page.getByRole('button', { name: 'Stop response' }).click();
  await visible(thread.getByText('Response stopped. Your draft is still here.'));
  cancelReply.resolve();
  assert.equal(await input.inputValue(), 'Explain Dispatch cancellation fixture.');
  assert.equal(await thread.getByText('Obsolete cancelled answer.').count(), 0);
  await input.fill('');
  await panel.locator('#ainourReset').click();
  await hidden(thread.getByText('Tell me about Safiy.'));
  assert.equal(sessions.size, 2);
  assert.equal(ticketSessions.length, 5);

  // Production-shaped disabled metadata still fails before microphone capture.
  allowVoice = false;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { location.hash = '#/projects'; });
  await page.reload();
  await page.locator('[data-explore="independent"]').click();
  await toggle.click();
  await visible(panel);
  await hidden(mic);
  assert.equal(await page.evaluate(() => window.testMicTracks.length), 0);
  assert.equal(await dock.evaluate((element) => element.getAnimations().length), 0);
  await input.fill('Draft survives language changes.');
  await page.locator('#desktopLanguageToggle').click();
  await wait(() =>
    document.documentElement.lang === 'fr' &&
    document.querySelector('#cardStage')?.textContent.includes('Projets choisis.')
  );
  assert.equal(await page.evaluate(() => localStorage.getItem('nour-os-locale')), 'fr');
  assert.equal(await page.evaluate(() => localStorage.getItem('ainour:locale')), 'fr');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('nour-os-session-locale')), 'fr');
  await visible(panel).catch(async (error) => {
    const state = await page.evaluate(() => ({
      consentShown: !document.querySelector('#ainourConsent')?.hidden,
      ready: document.body.classList.contains('ready'),
      draftRestored: Boolean(document.querySelector('#ainourInput')?.value),
      dock: document.querySelector('#ainourPill')?.dataset.conversation
    }));
    throw new Error(`${error.message}; ${JSON.stringify(state)}; ${errors.join(' | ')}`);
  });
  assert.equal(await input.inputValue(), 'Draft survives language changes.');
  assert.equal(await dock.getAttribute('data-conversation'), 'expanded');
  await input.press('Escape');
  await hidden(panel);
  await page.evaluate(() => { location.hash = '#/me'; });
  await wait(() => window.NourOS?.getStatus().route === '/me');
  await visible(page.locator('[data-me-brain]'));
  assert.match(await page.locator('[data-me-brain]').innerText(), /^Ma réflexion/i);
  if (process.env.NUPA_BROWSER_SMOKE !== '1') {
  await page.locator('#aboutView [data-nupa-presentation]').click();
  const presentation = page.locator('#ainourTour');
  await visible(presentation);
  let intakeCaptured = false;
  const startTextTour = async () => {
    await presentation.getByRole('button', { name: 'Utiliser le texte' }).click();
    await hidden(presentation);
    for (let step = 0; step < 2; step += 1) {
      const chip = thread.locator('.ainour-reply-chip').first();
      await visible(chip);
      if (!intakeCaptured) {
        intakeCaptured = true;
        await capture('00-text-intake');
      }
      await chip.click();
      await page.waitForTimeout(140);
    }
    await visible(thread.getByText(/visite interactive du portfolio de Nour/i).last());
    await capture('00b-text-briefing');
    const readyChip = thread.locator('.ainour-reply-chip').filter({ hasText: 'Commencer la visite' }).first();
    await visible(readyChip);
    await readyChip.click();
    await visible(resume);
  };
  const durationEstimate = await presentation.locator('#ainourPresentationEstimate').innerText();
  assert.match(durationEstimate, /minutes?/i, 'The chooser should show a duration estimate');
  assert.match(await presentation.locator('#ainourTourDetails').innerText(), /tout le portfolio|toutes les sections|whole portfolio|every section/i,
    'The chooser should advertise the full portfolio tour');
  await startTextTour();
  await visible(thread.getByText(/visite interactive du portfolio de Nour/i).last());
  await resume.click();
  await wait(() => window.NourOS?.getStatus().route === '/me/brain');
  await dock.getByRole('button', { name: 'Terminer la présentation' }).click();
  await hidden(resume);
  await visible(panel);
  assert.equal(await page.evaluate(() => window.testMicTracks.length), 0);
  await panel.locator('[data-ainour="minimize"]').click();
  await page.evaluate(() => { location.hash = '#/me'; });
  await wait(() => window.NourOS?.getStatus().route === '/me');
  await page.locator('#aboutView [data-nupa-presentation]').click();
  await presentation.getByLabel('Élément à mettre en avant (facultatif)').selectOption('ai');
  await startTextTour();
  await wait(() => window.NourOS?.getStatus().route === '/me');
  assert.doesNotMatch(await dock.locator('#ainourPillLabel').innerText(), /\d+\s*\/\s*\d+/,
    'The dock should not display a step count');
  await visible(dock.locator('#ainourTourRail'));
  assert.equal(await dock.locator('#ainourTourRail li').count(), 4);
  assert.match(await dock.locator('#ainourTourRail li[data-state="active"]').innerText(), /profil/i);
  const advanceTextTourTo = async (target) => {
    for (let attempt = 0; attempt < 37; attempt += 1) {
      const current = await page.evaluate(() => window.NourOS.getPresentationState().presentation.stepIndex);
      if (current >= target) return;
      await resume.click();
      try {
        await page.waitForFunction((step) => window.NourOS.getPresentationState().presentation.stepIndex > step, current);
      } catch (error) {
        const state = await page.evaluate(() => ({
          presentation: window.NourOS.getPresentationState().presentation,
          route: window.NourOS.getStatus().route,
          controls: [...document.querySelectorAll('#ainourPill button')].map((button) => ({
            action: button.dataset.ainour,
            hidden: button.hidden,
            label: button.getAttribute('aria-label')
          }))
        }));
        throw new Error(`${error.message}; target ${target}; ${JSON.stringify(state)}; ${errors.join(' | ')}`);
      }
    }
    throw new Error(`Presentation did not reach step ${target}`);
  };
  await advanceTextTourTo(5);
  await wait(() => window.NourOS?.getStatus().route === '/journey/entry');
  assert.match(await dock.locator('#ainourTourRail li[data-state="active"]').innerText(), /parcours/i);
  await advanceTextTourTo(11);
  await wait(() => window.NourOS?.getStatus().route === '/projects');
  assert.match(await dock.locator('#ainourTourRail li[data-state="active"]').innerText(), /projets/i);
  await resume.click();
  await wait(() => window.NourOS?.getStatus().route === '/projects/knowledge');
  await resume.click();
  await visible(thread.getByText(/Le défi d’affaires/).last());
  await resume.click();
  await visible(thread.getByText(/La contribution de Nour/).last());
  await dock.getByRole('button', { name: 'Terminer la présentation' }).click();
  const recap = thread.locator('.ainour-msg').filter({ hasText: 'Récapitulatif personnalisé' }).last();
  await visible(recap).catch(async (error) => {
    const state = await page.evaluate(() => ({
      route: window.NourOS?.getStatus().route,
      presentation: window.NourOS?.getPresentationState?.(),
      messages: [...document.querySelectorAll('.ainour-msg')].slice(-8).map((message) => message.textContent),
      controls: [...document.querySelectorAll('#ainourPill button')].map((button) => button.getAttribute('aria-label') || button.textContent)
    }));
    throw new Error(`${error.message}; tour completion state: ${JSON.stringify(state)}; ${errors.join(' | ')}`);
  });
  assert.match(await recap.textContent(), /Intérêts explicitement nommés : IA appliquée, systèmes d’affaires\./);
  assert.match(await recap.textContent(), /Nour a travaillé sur la structure des connaissances/);
  assert.ok(await recap.locator('a[href="#/projects/knowledge"]').isVisible());
  await page.evaluate(() => {
    window.__recapCopied = '';
    const clipboard = { writeText: async (text) => { window.__recapCopied = text; } };
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard }); }
    catch { navigator.clipboard.writeText = clipboard.writeText; }
  });
  await recap.getByRole('button', { name: 'Copier le récapitulatif' }).click();
  await wait(() => typeof window.__recapCopied === 'string' && window.__recapCopied.length > 0);
  const copiedRecap = await page.evaluate(() => window.__recapCopied);
  assert.match(copiedRecap, /Récapitulatif personnalisé/);
  assert.match(copiedRecap, /#\/projects\/knowledge/);
  assert.match(copiedRecap, /#\/contact/);
  const recapDownload = page.waitForEvent('download');
  await recap.getByRole('button', { name: 'Télécharger le récapitulatif' }).click();
  const download = await recapDownload;
  assert.match(download.suggestedFilename(), /^nour-chkair-visit-recap-\d{4}-\d{2}-\d{2}\.txt$/);
  const downloaded = [];
  for await (const chunk of await download.createReadStream()) downloaded.push(chunk);
  const downloadedRecap = Buffer.concat(downloaded).toString('utf8');
  assert.match(downloadedRecap, /Récapitulatif personnalisé/);
  assert.match(downloadedRecap, /#\/projects\/knowledge/);
  await page.reload();
  await page.locator('[data-explore="independent"]').click();
  await toggle.click();
  await visible(panel);
  const restoredRecap = thread.locator('.ainour-msg').filter({ hasText: 'Récapitulatif personnalisé' }).last();
  await visible(restoredRecap);
  assert.match(await restoredRecap.textContent(), /Intérêts explicitement nommés : IA appliquée, systèmes d’affaires\./);
  assert.ok(await restoredRecap.locator('a[href="#/projects/knowledge"]').isVisible());
  await restoredRecap.locator('a[href="#/projects/knowledge/flow"]').click();
  await wait(() => window.NourOS?.getStatus().route === '/projects/knowledge/flow');
  await hidden(panel);

  // Active text tour continuity: advance a tour, reload, and resume the same
  // cursor in text without restoring audio or microphone state.
  await page.evaluate(() => { location.hash = '#/me'; });
  await wait(() => window.NourOS?.getStatus().route === '/me');
  await page.locator('#aboutView [data-nupa-presentation]').click();
  await startTextTour();
  await resume.click();
  await wait(() => window.NourOS?.getPresentationState()?.presentation?.active === true &&
    window.NourOS.getPresentationState().presentation.stepIndex >= 2);
  const routeBeforeContinuityReload = await page.evaluate(() => window.NourOS.getStatus().route);
  const stepBeforeContinuityReload = await page.evaluate(() =>
    window.NourOS.getPresentationState().presentation.stepIndex);
  await page.reload();
  await page.locator('[data-explore="independent"]').click();
  await toggle.click();
  await visible(panel);
  const restoreTour = panel.locator('[data-ainour="restore-tour"]');
  await visible(restoreTour);
  await restoreTour.click();
  await wait(() => window.NourOS?.getPresentationState()?.presentation?.active === true);
  await visible(resume);
  assert.equal(await page.evaluate(() => window.NourOS.getStatus().route), routeBeforeContinuityReload);
  assert.equal(await page.evaluate(() => window.NourOS.getPresentationState().presentation.stepIndex),
    stepBeforeContinuityReload);
  await dock.getByRole('button', { name: 'Terminer la présentation' }).click();
  await hidden(resume);

  await page.clock.install();
  await page.evaluate(() => { location.hash = '#/me'; });
  await wait(() => window.NourOS?.getStatus().route === '/me');
  await page.locator('#aboutView [data-nupa-presentation]').click();
  await startTextTour();
  await page.clock.fastForward(360_000);
  await dockState('presentation', 'running');
  const replies = thread.locator('.ainour-msg.assistant');
  const beforeContinuing = await replies.count();
  await resume.click();
  await visible(replies.nth(beforeContinuing));
  await dock.getByRole('button', { name: 'Terminer la présentation' }).click();
  await hidden(resume);
  await visible(panel);
  await panel.locator('[data-ainour="minimize"]').click();
  await page.evaluate(() => { location.hash = '#/projects/h2ops'; });
  await wait(() => window.NourOS?.getStatus().route === '/projects/h2ops');
  const overviewClearance = await page.evaluate(() => {
    const dockTop = document.querySelector('#ainourPill').getBoundingClientRect().top;
    return [...document.querySelectorAll('#project, #project .pw-overview-window, #project .pw-overview-cta')]
      .filter((element) => element.getBoundingClientRect().height > 0)
      .map((element) => ({ name: element.id || element.className, gap: dockTop - element.getBoundingClientRect().bottom }));
  });
  assert.ok(overviewClearance.length > 3);
  assert.ok(overviewClearance.every(({ gap }) => gap >= 0), JSON.stringify(overviewClearance));
  await page.locator('#project [data-nupa-presentation]').click();
  await visible(presentation);
  assert.match(await presentation.locator('#ainourTourDetails').innerText(), /tout le portfolio|toutes les sections|whole portfolio|every section/i);
  await startTextTour();
  await visible(page.locator('.ai-text-highlight').first());
  await hidden(page.locator('.ai-pres-caption'));
  await hidden(page.locator('.ai-pres-dim'));
  assert.equal(await page.locator('.ai-pres-cursor:not([hidden]) .ai-pres-pointer').count(), 0,
    'Text highlights should not draw a cursor');
  await capture('05-text-fade-highlight');
  await visible(resume);
  await wait(() => window.NourOS?.getStatus().route === '/me' &&
    window.NourOS.getPresentationState()?.presentation?.active === true);
  await dock.getByRole('button', { name: 'Terminer la présentation' }).click();
  await page.evaluate(() => { location.hash = '#/me'; });
  await wait(() => window.NourOS?.getStatus().route === '/me');
  await page.locator('#aboutView [data-nupa-presentation]').click();
  await startTextTour();
  await resume.click();
  await wait(() => window.NourOS.getPresentationState()?.presentation?.stepIndex >= 2);
  await resume.click();
  await wait(() => window.NourOS.getPresentationState()?.presentation?.stepIndex >= 3);
  assert.equal(await thread.locator('.ainour-reply-chip').count(), 0,
    'No check-in should interrupt the middle of the profile');
  await resume.click();
  await wait(() => window.NourOS.getPresentationState()?.presentation?.stepIndex >= 4);
  const checkInChips = thread.locator('.ainour-reply-chip');
  await visible(checkInChips.first());
  assert.equal(await checkInChips.count(), 3, 'The profile boundary offers three short answers');
  await capture('06-text-checkin');
  await thread.getByRole('button', { name: 'C’est clair' }).click();
  await wait(() => window.NourOS.getPresentationState()?.presentation?.stepIndex >= 5);
  await visible(page.locator('.ai-text-highlight').first());
  await hidden(page.locator('.ai-pres-caption'));
  await hidden(page.locator('.ai-pres-dim'));
  await dock.getByRole('button', { name: 'Terminer la présentation' }).click();
  const verifiedDestinations = await page.evaluate(async () => {
    const { executePortfolioAction } = await import('/src/ai-nour/portfolio-actions.js');
    const { PROJECTS } = await import('/src/data/projects.js');
    const { PROFESSIONAL_CHAPTERS } = await import('/src/data/journey.js');
    const actions = [
      ...['home', 'me', 'brain', 'journey', 'projects', 'contact'].map((section) => ({ type: 'navigate', section })),
      ...PROFESSIONAL_CHAPTERS.map(({ id }) => ({ type: 'openJourneyChapter', chapterId: id })),
      ...PROJECTS.flatMap(({ id, flow }) => [
        { type: 'openProject', projectId: id },
        { type: 'openProjectFlow', projectId: id },
        ...flow.nodes.map(({ id: nodeId }) => ({ type: 'openProjectFlow', projectId: id, nodeId }))
      ])
    ];
    for (let index = 0; index < actions.length; index++) {
      const result = await executePortfolioAction(window.NourOS, actions[index],
        { current: () => true, turnId: 'browser-suite', actionId: String(index) });
      if (result.status !== 'verified') throw new Error(`Destination not verified: ${JSON.stringify(result)}`);
    }
    return actions.length;
  });
  assert.ok(verifiedDestinations >= 50);
  await page.evaluate(() => { location.hash = '#/professional-overview'; });
  await wait(() => window.NourOS?.getStatus().route === '/professional-overview' &&
    document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'false');
  assert.match(await page.locator('#visitorBriefTitle').innerText(), /Nour Chkair/);
  assert.match(await page.locator('#visitorBriefContent').innerText(), /Aperçu professionnel/i);
  await page.locator('#visitorBriefContent a[href="#/case-study/nour-os-nupa"]').click();
  await wait(() => window.NourOS?.getStatus().route === '/case-study/nour-os-nupa' &&
    document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'false');
  assert.match(await page.locator('#visitorBriefTitle').innerText(), /Nour OS et Nupa/);
  assert.match(await page.locator('#visitorBriefContent').innerText(), /ni séance vocale en direct/);
  await page.locator('#visitorBriefContent a[href="#/professional-overview"]').click();
  await wait(() => window.NourOS?.getStatus().route === '/professional-overview' &&
    document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'false');
  for (const [alias, canonical] of [
    ['/about', '/me'], ['/about-me', '/me'], ['/professional', '/journey'],
    ['/about/professional', '/journey'], ['/overview', '/professional-overview'],
    ['/case-study/nupa', '/case-study/nour-os-nupa']
  ]) {
    await page.evaluate((hash) => { location.hash = `#${hash}`; }, alias);
    await page.waitForFunction((route) => window.NourOS?.getStatus().route === route, canonical);
    assert.equal(await page.evaluate(() => window.NourOS.getStatus().section),
      canonical === '/me' ? 'me' : canonical === '/journey' ? 'journey'
        : canonical === '/professional-overview' ? 'quickView' : 'caseStudy',
      `legacy alias ${alias} resolves to its supported view`);
  }
  await page.evaluate(() => { location.hash = '#/home'; });
  await wait(() => window.NourOS?.getStatus().route === '/home');
  if (await panel.evaluate((element) => element.hidden)) await toggle.click();
  await visible(panel);
  await input.fill('Where did Nour work on dispatch?');
  await input.press('Enter');
  const sourceLink = thread.locator('.ainour-source-link').last();
  await visible(sourceLink);
  assert.match(await sourceLink.innerText(), /open in portfolio/i);
  await capture('07-source-link');
  await sourceLink.click();
  await wait(() => window.NourOS?.getStatus().route === '/projects/h2ops');
  await hidden(panel);
  await page.goto(`${portfolio}/terms/index.html`);
  await wait(() => document.documentElement.lang === 'fr' && getComputedStyle(document.querySelector('#francais')).display !== 'none');
  assert.equal(await page.title(), 'Conditions d’utilisation — Nour Chkair / Nupa');
  assert.equal(await page.locator('#english h1').isVisible(), false);
  assert.equal(await page.locator('#francais h1').isVisible(), true);
  await page.locator('[data-site-language-toggle]').click();
  await wait(() => document.documentElement.lang === 'en' && getComputedStyle(document.querySelector('#english')).display !== 'none');
  assert.equal(await page.title(), 'Terms of Use — Nour Chkair / Nupa');
  await page.goto(`${portfolio}/privacy/index.html`);
  await wait(() => document.documentElement.lang === 'en' && getComputedStyle(document.querySelector('#english')).display !== 'none');
  assert.equal(await page.title(), 'Privacy Policy — Nour Chkair / Nupa');
  await page.locator('[data-site-language-toggle]').click();
  await wait(() => document.documentElement.lang === 'fr' && getComputedStyle(document.querySelector('#francais')).display !== 'none');
  assert.equal(await page.title(), 'Politique de confidentialité — Nour Chkair / Nupa');
  }
  const cspViolations = await page.evaluate(() => window.__nourCspViolations || []);
  assert.deepEqual(cspViolations, [], 'Desktop smoke triggered a Content Security Policy violation');
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpectedRequests, []);
  console.log(`${process.env.NUPA_BROWSER_SMOKE === '1' ? 'Nupa desktop mock smoke' : 'Desktop mock checks'} passed; screenshots:`, output);
} finally {
  await browser?.close();
  await rm(fixtureDir, { recursive: true });
}
