// Run after npm run build. Supply PLAYWRIGHT_MODULE for an external Playwright install.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = resolve(process.env.NUPA_PHASE23_RESULTS || process.env.NUPA_MOBILE_FIXES_RESULTS || 'results/mobile-fixes');
const dist = resolve('dist');
const portfolio = 'https://portfolio.test';
const api = 'https://api.nourchkair.com';
const fixtureDir = await mkdtemp(join(tmpdir(), 'nupa-mobile-fixes-'));
const report = { profiles: [], interactions: [], apiRequests: [], pageErrors: [], unexpectedRequests: [] };
let browser;
let gateway;
let socketReady = Promise.withResolvers();
let remainingMs = 600_000;
let mockChatUnavailable = false;
const resetsAt = Date.now() + 3_600_000;
const withTimeout = (promise, message) => Promise.race([
  promise,
  new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), 12_000);
    timer.unref();
  })
]);
const sendFrame = (frame) => gateway.send(JSON.stringify(frame));

const profiles = [
  { name: '320x640', width: 320, height: 640 },
  { name: '360x800', width: 360, height: 800 },
  { name: '375x667', width: 375, height: 667 },
  { name: '390x844-safe-area', width: 390, height: 844, insets: { top: 47, bottom: 34, left: 0, right: 0 } },
  { name: '430x932', width: 430, height: 932 },
  { name: '667x375', width: 667, height: 375, insets: { top: 0, bottom: 0, left: 44, right: 44 } },
  { name: '844x390-landscape', width: 844, height: 390, insets: { top: 0, bottom: 0, left: 44, right: 44 } },
  { name: '915x412-landscape', width: 915, height: 412 },
  { name: '768x1024-tablet', width: 768, height: 1024 },
  { name: '820x1180-tablet', width: 820, height: 1180 },
  { name: '1180x820-tablet-landscape', width: 1180, height: 820 },
  { name: '1280x800-tablet-landscape', width: 1280, height: 800 }
];

const visible = (page, selector) => page.locator(selector).waitFor({ state: 'visible' });
const hidden = (page, selector) => page.locator(selector).waitFor({ state: 'hidden' });
const dockState = (page, name, value) => visible(page, `#ainourPill[data-${name}="${value}"]`);
const capture = (page, name) => page.screenshot({
  path: join(output, `${name}.jpg`),
  quality: 86,
  animations: 'disabled'
});

async function routeTo(page, path) {
  await page.evaluate((next) => { location.hash = next; }, path);
  await page.waitForFunction((next) => window.NourOS?.getStatus().route === next, path);
  await page.waitForTimeout(220);
}

async function liveGeometry(page, profile, state) {
  const result = await page.evaluate(({ profile, state, insets }) => {
    const round = (value) => Math.round(value * 10) / 10;
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height) };
    };
    const hit = (element) => {
      if (!element || element.hidden || getComputedStyle(element).display === 'none') return null;
      const rect = element.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const target = document.elementFromPoint(x, y);
      return {
        label: element.getAttribute('aria-label') || element.dataset.ainour || element.id,
        box: box(element),
        receivesHit: Boolean(target && (target === element || element.contains(target))),
        hitTarget: target?.id || target?.getAttribute('aria-label') || target?.tagName || null
      };
    };
    const pill = document.querySelector('#ainourPill');
    const input = document.querySelector('#ainourInput');
    const controls = document.querySelector('#ainourVoiceControls');
    const dockRow = pill.querySelector('.ainour-dock-row');
    const composeBar = document.querySelector('#ainourPill .ainour-compose-bar');
    const statusIcon = pill.querySelector('.ainour-status-icon');
    const selectors = [
      '[data-ainour="mode-voice"]',
      '[data-ainour="presentation-pause"]',
      '[data-ainour="presentation-resume"]',
      '[data-ainour="mode-text"]',
      '[data-ainour="end-live"]',
      '#ainourSend'
    ];
    const buttons = selectors.map((selector) => hit(pill.querySelector(selector))).filter(Boolean);
    const overlappingControls = buttons.flatMap((button, index) => buttons.slice(index + 1)
      .filter((next) => button.box.x < next.box.x + next.box.width && button.box.x + button.box.width > next.box.x &&
        button.box.y < next.box.y + next.box.height && button.box.y + button.box.height > next.box.y)
      .map((next) => [button.label, next.label]));
    return {
      profile,
      state,
      viewport: [innerWidth, innerHeight],
      dock: box(pill),
      dockEdgeClearance: {
        left: round(pill.getBoundingClientRect().left),
        right: round(innerWidth - pill.getBoundingClientRect().right),
        bottom: round(innerHeight - pill.getBoundingClientRect().bottom)
      },
      safeInsets: insets,
      controls: box(controls),
      composeBar: box(composeBar),
      controlsBesideComposer: controls.parentElement === dockRow &&
        !composeBar.contains(controls) &&
        controls.querySelector('[data-ainour="mode-voice"]') === pill.querySelector('[data-ainour="mode-voice"]') &&
        (pill.querySelector('#ainourSend').hidden || controls.contains(pill.querySelector('#ainourSend'))),
      statusInsideComposer: statusIcon.closest('.ainour-compose-bar') === composeBar,
      composeBarChildren: [...composeBar.children]
        .filter((element) => !element.hidden && getComputedStyle(element).display !== 'none')
        .map((element) => element.id || element.className),
      liveOuterSurface: {
        borderWidth: getComputedStyle(pill).borderTopWidth,
        background: getComputedStyle(pill).backgroundColor,
        backdrop: getComputedStyle(pill).backdropFilter,
        shadow: getComputedStyle(pill).boxShadow
      },
      composer: box(document.querySelector('#ainourDockEntry')),
      input: box(input),
      inputReceivesHit: hit(input)?.receivesHit,
      inputFont: getComputedStyle(input).fontSize,
      countdownCount: pill.querySelectorAll('#ainourVoiceAllowance, .ainour-dock-time').length,
      overlappingControls,
      buttons,
      dockReserve: getComputedStyle(document.documentElement).getPropertyValue('--ainour-dock-reserve').trim(),
      expectedDockReserve: `${Math.ceil(pill.getBoundingClientRect().height +
        Math.max(0, innerHeight - pill.getBoundingClientRect().bottom) + 16)}px`,
      compactVoiceLayout: getComputedStyle(controls).display === 'flex'
    };
  }, { profile: profile.name, state, insets: profile.insets || { top: 0, bottom: 0, left: 0, right: 0 } });

  assert.ok(result.input.width > 60, `${profile.name} ${state}: input width was ${result.input.width}px`);
  assert.ok(result.composeBar.width >= 90,
    `${profile.name} ${state}: text bar is too narrow (${JSON.stringify({ dock: result.dock, composer: result.composer, composeBar: result.composeBar })})`);
  assert.equal(result.dockReserve, result.expectedDockReserve, `${profile.name} ${state}: dock reserve is stale`);
  assert.equal(result.countdownCount, 0, `${profile.name} ${state}: voice countdown is still mounted`);
  assert.ok(result.buttons.length >= 3, `${profile.name} ${state}: expected voice controls were hidden`);
  assert.equal(result.controlsBesideComposer, true, `${profile.name} ${state}: voice controls are not beside the text bar`);
  assert.equal(result.statusInsideComposer, true, `${profile.name} ${state}: status dot escaped the text bar`);
  assert.ok(result.composeBarChildren.every((child) =>
    child === 'ainour-status-icon' || child === 'ainourInput'
  ), `${profile.name} ${state}: a control was nested in the text bar (${JSON.stringify(result.composeBarChildren)})`);
  if (state !== 'typing-and-expanded-chat') {
    assert.equal(result.liveOuterSurface.borderWidth, '0px', `${profile.name} ${state}: voice dock retained an enclosing border`);
    assert.equal(result.liveOuterSurface.background, 'rgba(0, 0, 0, 0)', `${profile.name} ${state}: voice dock retained an enclosing fill`);
    assert.equal(result.liveOuterSurface.backdrop, 'none', `${profile.name} ${state}: voice dock retained an enclosing blur`);
    assert.equal(result.liveOuterSurface.shadow, 'none', `${profile.name} ${state}: voice dock retained an enclosing shadow`);
  }
  assert.equal(result.compactVoiceLayout, true, `${profile.name} ${state}: voice controls are not separate from the text bar`);
  assert.deepEqual(result.overlappingControls, [], `${profile.name} ${state}: voice controls overlap`);
  assert.ok(result.dockEdgeClearance.left >= result.safeInsets.left,
    `${profile.name} ${state}: dock overlaps the left safe area`);
  assert.ok(result.dockEdgeClearance.right >= result.safeInsets.right,
    `${profile.name} ${state}: dock overlaps the right safe area`);
  assert.ok(result.dockEdgeClearance.bottom >= result.safeInsets.bottom,
    `${profile.name} ${state}: dock overlaps the bottom safe area`);
  if (state === 'listening-presenting') {
    assert.ok(result.composeBar.height <= 104, `${profile.name}: integrated voice bar grew to ${result.composeBar.height}px`);
  }
  for (const button of result.buttons) {
    assert.equal(button.receivesHit, true,
      `${profile.name} ${state}: ${button.label} missed its center hit test (${JSON.stringify(button)}; controls=${JSON.stringify(result.buttons)}; composer=${JSON.stringify(result.composeBar)})`);
  }
  report.profiles.push(result);
  return result;
}

async function main() {
  await mkdir(output, { recursive: true });
  const silence = join(fixtureDir, 'silence.wav');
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
  await writeFile(silence, wav);

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${silence}`
    ]
  });
  const first = profiles[0];
  const context = await browser.newContext({
    viewport: { width: first.width, height: first.height },
    screen: { width: first.width, height: first.height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
    permissions: ['microphone'],
    reducedMotion: 'reduce'
  });
  await context.addInitScript(() => localStorage.setItem('nour-os-scene', '3'));

  await context.routeWebSocket('**/*', (socket) => {
    if (socket.url() !== 'wss://api.nourchkair.com/api/live/gateway') {
      report.unexpectedRequests.push(socket.url());
      return socket.close();
    }
    gateway = socket;
    socketReady.resolve(socket);
    socket.onMessage((wire) => {
      const frame = JSON.parse(wire);
      if (frame.clientContent?.resumeId) {
        sendFrame({ gateway: { resumeId: frame.clientContent.resumeId, resumeStatus: 'accepted' } });
      }
      if (frame.end) {
        sendFrame({ gateway: { ended: true, code: 'END', remainingMs, resetsAt } });
        socket.close({ code: 1000, reason: 'mock ended' });
      }
    });
  });

  await context.route('**/*', async (route) => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin === portfolio) {
      const file = resolve(dist, `.${pathname === '/' ? '/index.html' : pathname}`);
      assert.ok(file.startsWith(`${dist}${sep}`));
      return route.fulfill({ path: file }).catch(() => route.fulfill({ status: 404 }));
    }
    if (origin !== api) {
      report.unexpectedRequests.push(request.url());
      return route.abort();
    }
    const headers = {
      'access-control-allow-origin': portfolio,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, x-owner-token, x-prototype-key'
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    assert.equal(request.headers()['x-prototype-key'], 'mock-private-beta-key');
    const json = (body, status = 200) => route.fulfill({ status, headers, json: body });
    const body = request.postDataJSON();
    report.apiRequests.push(pathname);
    if (pathname === '/api/owner') return json({ ownerToken: 'mock-mobile-fixes-owner' });
    if (pathname === '/api/meta') return json({
      flags: { assistant_enabled: true, text_enabled: true, live_enabled: true },
      voiceGateway: true,
      voiceAllowance: { remainingMs, resetsAt }
    });
    if (pathname === '/api/session') return json({
      session: { id: 'mobile-fixes-session', locale: body?.locale || 'en', messages: [] }
    });
    if (pathname.startsWith('/api/session/')) return json({
      session: { id: 'mobile-fixes-session', locale: 'en', messages: [] }
    });
    if (pathname === '/api/chat') return mockChatUnavailable
      ? json({ error: { code: 'TEMPORARY_UNAVAILABLE', message: 'Mock chat unavailable.' } }, 503)
      : json({
        sessionId: 'mobile-fixes-session',
        locale: 'en',
        reply: 'The mock response confirms text remains available during voice.',
        actions: []
      });
    if (pathname === '/api/live/gateway-ticket') return json({
      sessionId: 'mobile-fixes-session',
      gatewayId: 'mock-mobile-gateway',
      ticket: 'mock-mobile-ticket',
      remainingMs,
      resetsAt
    });
    if (pathname === '/api/tools/execute') return json({
      ok: true,
      result: { summary: 'Mock presentation started.' },
      actions: [{ type: 'presentationStart', projectId: 'safiy', totalSteps: 3 }]
    });
    if (pathname === '/api/live/diagnostic') return json({ ok: true });
    return json({}, 404);
  });

  const page = await context.newPage();
  page.setDefaultTimeout(8_000);
  page.on('pageerror', (error) => report.pageErrors.push(error.message));
  const cdp = await context.newCDPSession(page);
  const dock = page.locator('#ainourPill');
  const mic = page.locator('[data-ainour="mode-voice"]');
  const toggle = page.locator('[data-ainour="mode-text"]');
  const pause = page.locator('[data-ainour="presentation-pause"]');
  const resume = page.locator('[data-ainour="presentation-resume"]');
  const end = page.locator('[data-ainour="end-live"]');
  const input = page.locator('#ainourInput');
  const thread = page.locator('#ainourThread');

  await page.goto(`${portfolio}/`);
  await page.locator('[data-explore="independent"]').tap();
  await toggle.waitFor({ state: 'visible' });
  await toggle.tap();
  await visible(page, '#ainourConsentBtn');
  await page.locator('#ainourConsentBtn').tap();
  const betaKey = page.locator('#ainourKey');
  await visible(page, '#ainourKey');
  await betaKey.fill('mock-private-beta-key');
  await betaKey.press('Enter');
  await visible(page, '#ainourBody');
  assert.equal(await input.evaluate(element => document.activeElement === element), false,
    'Opening chat after consent should not focus the composer or summon the keyboard');
  await page.locator('#ainourPanel [data-ainour="minimize"]').tap();
  await hidden(page, '#ainourPanel');
  await dockState(page, 'service', 'ready');
  const collapsedReady = await page.evaluate(() => {
    const pill=document.querySelector('#ainourPill');
    const outer=getComputedStyle(pill);
    const composer=getComputedStyle(pill.querySelector('.ainour-compose-bar'));
    const status=getComputedStyle(pill.querySelector('.ainour-status-icon'));
    return {
      conversation:pill.dataset.conversation,
      service:pill.dataset.service,
      borderColor:outer.borderTopColor,
      backgroundColor:outer.backgroundColor,
      backdropFilter:outer.backdropFilter,
      boxShadow:outer.boxShadow,
      composerBorder:composer.borderTopColor,
      statusDisplay:status.display,
      statusColor:status.backgroundColor,
      statusTitle:pill.querySelector('.ainour-status-icon').title,
      placeholder:pill.querySelector('#ainourInput').placeholder
    };
  });
  assert.equal(collapsedReady.conversation,'minimized');
  assert.equal(collapsedReady.service,'ready');
  assert.ok(['transparent','rgba(0, 0, 0, 0)'].includes(collapsedReady.borderColor),
    `Collapsed composer retained an outer border: ${JSON.stringify(collapsedReady)}`);
  assert.equal(collapsedReady.backgroundColor,'rgba(0, 0, 0, 0)');
  assert.equal(collapsedReady.backdropFilter,'none');
  assert.equal(collapsedReady.boxShadow,'none');
  assert.notEqual(collapsedReady.composerBorder,'rgba(0, 0, 0, 0)',
    'The single inner composer pill should remain visible');
  assert.equal(collapsedReady.statusColor,'rgb(126, 231, 196)',
    'A ready Nupa service should use a green status dot');
  assert.equal(collapsedReady.statusTitle,'Nupa is working');
  report.interactions.push({ name:'collapsed composer is a single pill with a green ready dot', ...collapsedReady });

  await mic.tap();
  assert.ok(await page.locator('#ainourMicCopy').evaluate(element => element.classList.contains('sr-only')));
  assert.equal(await mic.getAttribute('aria-describedby'), 'ainourMicCopy');
  const ready = withTimeout(socketReady.promise, 'Mock voice gateway did not connect');
  await ready;
  sendFrame({ gateway: { remainingMs, resetsAt } });
  sendFrame({ setupComplete: {} });
  await dockState(page, 'state', 'listening');
  await hidden(page, '#ainourPanel');
  assert.equal(await page.locator('#ainourVoiceAllowance').count(), 0,
    'Voice mode should not show a countdown');
  report.interactions.push({ name: 'voice activation remains independent of chat expansion', chatExpanded: false });

  await cdp.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top: 0, bottom: 0, left: 0, right: 0 }
  });
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
  await page.setViewportSize({ width: first.width, height: first.height });
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--ainour-dock-reserve') !== '');
  await liveGeometry(page, first, 'listening');
  await capture(page, 'after-voice-listening-320x640');

  sendFrame({ toolCall: { functionCalls: [{
    id: 'mock-presentation',
    name: 'presentProject',
    args: { projectId: 'safiy' }
  }] } });
  await visible(page, '[data-ainour="presentation-pause"]');
  await dockState(page, 'presentation', 'running');

  for (const profile of profiles) {
    await page.setViewportSize({ width: profile.width, height: profile.height });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: profile.insets || { top: 0, bottom: 0, left: 0, right: 0 }
    });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForFunction(() => {
      const pill = document.querySelector('#ainourPill');
      if (!pill) return false;
      const rect = pill.getBoundingClientRect();
      const expected = `${Math.ceil(rect.height + Math.max(0, innerHeight - rect.bottom) + 16)}px`;
      return getComputedStyle(document.documentElement).getPropertyValue('--ainour-dock-reserve').trim() === expected;
    });
    await page.waitForFunction(() => document.fonts.status === 'loaded');
    await page.waitForFunction(() => {
      const dock = document.querySelector('#ainourPill');
      const input = document.querySelector('#ainourInput');
      return dock && input && dock.dataset.live === 'true' && input.getBoundingClientRect().width > 0;
    });
    await liveGeometry(page, profile, 'listening-presenting');
    if (profile.name === '390x844-safe-area') await capture(page, 'after-voice-listening-390x844-safe-area');
    if (profile.name === '844x390-landscape') {
      await input.fill('Draft preserved through rotation');
      await capture(page, 'after-voice-landscape-844x390');
      assert.equal(await input.inputValue(), 'Draft preserved through rotation');
      report.interactions.push({ name: 'draft survives portrait-to-landscape resize', value: await input.inputValue() });
      await input.fill('');
    }
  }

  const narrow = profiles[0];
  await page.setViewportSize({ width: narrow.width, height: narrow.height });
  await page.waitForFunction(() => document.querySelector('#ainourPill')?.dataset.presentation === 'running');
  await pause.tap();
  await dockState(page, 'presentation', 'paused');
  await visible(page, '[data-ainour="presentation-resume"]');
  const paused = await liveGeometry(page, narrow, 'paused');
  await capture(page, 'after-voice-paused-320x640');
  report.interactions.push({ name: 'pause control hit test', hit: paused.buttons.find(({ label }) => label === 'Resume presentation') });

  sendFrame({ serverContent: { turnComplete: true } });
  await resume.tap();
  await dockState(page, 'presentation', 'running');
  await mic.tap();
  await dockState(page, 'muted', 'true');
  const muted = await liveGeometry(page, narrow, 'muted');
  await capture(page, 'after-voice-muted-320x640');
  report.interactions.push({ name: 'mute control hit test', hit: muted.buttons.find(({ label }) => label === 'Unmute microphone') });
  await mic.tap();
  await dockState(page, 'muted', 'false');

  const audio = Buffer.alloc(24_000 * 2).toString('base64');
  sendFrame({ serverContent: {
    outputTranscription: { text: 'A mocked spoken response.' },
    modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: audio } }] },
    turnComplete: true
  } });
  await dockState(page, 'state', 'speaking');
  const speakingProfile = profiles[2];
  await page.setViewportSize({ width: speakingProfile.width, height: speakingProfile.height });
  const speaking = await liveGeometry(page, speakingProfile, 'speaking-presenting');
  await capture(page, 'after-voice-speaking-375x667');
  report.interactions.push({ name: 'speaking controls hit test', controls: speaking.buttons });

  await page.setViewportSize({ width: narrow.width, height: narrow.height });
  const activeDraft = 'Text follow-up while Nupa presents';
  await input.fill(activeDraft);
  assert.equal(await input.inputValue(), activeDraft, 'Draft was not retained after typing');
  await visible(page, '#ainourSend');
  const typing = await liveGeometry(page, narrow, 'typing-during-presentation');
  assert.equal(await input.inputValue(), activeDraft, 'Draft was lost while measuring the active composer');
  assert.ok(typing.input.width > 100,
    `Text input became too narrow while voice was active: ${JSON.stringify({ dock: typing.dock, controls: typing.controls, composeBar: typing.composeBar, input: typing.input, buttons: typing.buttons })}`);
  const sendHit = await page.evaluate(() => {
    const button = document.querySelector('#ainourSend');
    const rect = button.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return { width: rect.width, height: rect.height, receivesHit: Boolean(hit && (hit === button || button.contains(hit))) };
  });
  assert.equal(sendHit.receivesHit, true, 'Send missed its center hit test while voice was active');
  await capture(page, 'after-voice-typing-320x640');
  await page.locator('#ainourSend').tap();
  await page.waitForFunction(() =>
    document.querySelector('#ainourThread')?.textContent.includes('The mock response confirms text remains available during voice.')
  );
  await page.waitForFunction(() => document.querySelector('#ainourInput')?.value === '');
  assert.equal(await input.inputValue(), '');
  report.interactions.push({ name: 'send while voice is active', send: sendHit, draft: activeDraft });

  await toggle.tap();
  await visible(page, '#ainourPanel');
  await visible(page, '[data-ainour="mode-text"]');
  assert.equal(await input.evaluate(element => document.activeElement === element), false,
    'Opening an existing conversation should not focus the composer');
  await page.locator('#ainourThread')
    .getByText('The mock response confirms text remains available during voice.', { exact: true })
    .first()
    .waitFor({ state: 'visible' });
  const expanded = await liveGeometry(page, narrow, 'typing-and-expanded-chat');
  await capture(page, 'after-voice-expanded-chat-320x640');
  assert.ok(expanded.input.width > 100);
  await input.tap();
  assert.equal(await input.evaluate(element => document.activeElement === element), true,
    'Tapping the composer should focus it and allow the visitor to type');
  await toggle.tap();
  await hidden(page, '#ainourPanel');

  const brainResults = [];
  const flowResults = [];
  for (const profile of profiles) {
    await page.setViewportSize({ width: profile.width, height: profile.height });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: profile.insets || { top: 0, bottom: 0, left: 0, right: 0 }
    });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForFunction(() => {
      const pill = document.querySelector('#ainourPill');
      if (!pill) return false;
      const rect = pill.getBoundingClientRect();
      const expected = `${Math.ceil(rect.height + Math.max(0, innerHeight - rect.bottom) + 16)}px`;
      return getComputedStyle(document.documentElement).getPropertyValue('--ainour-dock-reserve').trim() === expected;
    });
    await routeTo(page, '/me');
    const meScroller = page.locator('#aboutMeContent');
    await meScroller.evaluate((element) => { element.scrollTop = element.scrollHeight; });
    await page.waitForFunction(() => {
      const element = document.querySelector('#aboutMeContent');
      return element && element.scrollTop >= element.scrollHeight - element.clientHeight - 1;
    });
    const brainHit = await page.evaluate(() => {
      const button = document.querySelector('[data-me-brain]');
      const rect = button.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        receivesHit: Boolean(hit && (hit === button || button.contains(hit))),
        hitTarget: hit?.id || hit?.className || hit?.tagName,
        scrollTop: document.querySelector('#aboutMeContent').scrollTop,
        maxScroll: document.querySelector('#aboutMeContent').scrollHeight - document.querySelector('#aboutMeContent').clientHeight,
        reserve: getComputedStyle(document.documentElement).getPropertyValue('--ainour-dock-reserve').trim()
      };
    });
    assert.equal(brainHit.receivesHit, true, `${profile.name}: My Brain CTA center is obstructed`);
    if (['320x640', '360x800', '390x844-safe-area', '820x1180-tablet', '1180x820-tablet-landscape'].includes(profile.name)) {
      await capture(page, `after-me-bottom-${profile.name}`);
    }
    await page.locator('[data-me-brain]').tap();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/me/brain');
    brainResults.push({ profile: profile.name, ...brainHit });

    await routeTo(page, '/me');
    await routeTo(page, '/projects/safiy');
    const flowCta = page.locator('[data-project-flow]');
    await flowCta.evaluate((button) => button.scrollIntoView({
      block: 'center',
      inline: 'nearest',
      behavior: 'instant'
    }));
    const flowHit = await page.evaluate(() => {
      const button = document.querySelector('[data-project-flow]');
      const rect = button.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        receivesHit: Boolean(hit && (hit === button || button.contains(hit))),
        hitTarget: hit?.id || hit?.className || hit?.tagName,
        pill: (() => {
          const dock = document.querySelector('#ainourPill');
          const dockRect = dock?.getBoundingClientRect();
          return dockRect && { x: dockRect.x, y: dockRect.y, width: dockRect.width, height: dockRect.height };
        })(),
        reserve: getComputedStyle(document.documentElement).getPropertyValue('--ainour-dock-reserve').trim(),
        project: (() => {
          const overlay = document.querySelector('#project');
          const shell = overlay?.querySelector('.pw-shell');
          const canvas = overlay?.querySelector('.pw-canvas');
          return {
            overlay: overlay?.getBoundingClientRect().toJSON(),
            shell: shell?.getBoundingClientRect().toJSON(),
            canvas: canvas?.getBoundingClientRect().toJSON(),
            scrollTop: overlay?.scrollTop,
            scrollHeight: overlay?.scrollHeight,
            clientHeight: overlay?.clientHeight
          };
        })()
      };
    });
    assert.equal(flowHit.receivesHit, true,
      `${profile.name}: Project workflow CTA center is obstructed: ${JSON.stringify(flowHit)}`);
    await flowCta.tap();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/safiy/flow');
    flowResults.push({ profile: profile.name, ...flowHit });
  }
  report.interactions.push({ name: 'My Brain CTA actual center hit test after scrolling to the end', results: brainResults });
  report.interactions.push({ name: 'project workflow CTA actual center hit test after scrolling into view', results: flowResults });

  await end.tap();
  await hidden(page, '[data-ainour="end-live"]');
  await page.waitForFunction(() => {
    const pill = document.querySelector('#ainourPill');
    return pill?.dataset.live === 'false' &&
      document.documentElement.style.getPropertyValue('--ainour-dock-reserve') !== '';
  });
  const idleDock = await page.evaluate(() => {
    const pill = document.querySelector('#ainourPill');
    const rect = pill.getBoundingClientRect();
    const expected = Math.ceil(rect.height + Math.max(0, innerHeight - rect.bottom) + 16);
    return {
      height: rect.height,
      reserve: getComputedStyle(document.documentElement).getPropertyValue('--ainour-dock-reserve').trim(),
      expectedReserve: `${expected}px`
    };
  });
  assert.equal(idleDock.reserve, idleDock.expectedReserve, 'Dock reserve was not recalculated when voice ended');
  report.interactions.push({ name: 'dock reserve recalculated after voice ended', ...idleDock });

  await page.setViewportSize({ width: first.width, height: first.height });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top: 0, bottom: 0, left: 0, right: 0 }
  });
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
  await input.fill('Mobile idle composer switches to Send');
  await visible(page, '#ainourSend');
  await hidden(page, '[data-ainour="mode-voice"]');
  const idleSendHit = await page.evaluate(() => {
    const button = document.querySelector('#ainourSend');
    const rect = button.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return { width: rect.width, height: rect.height, receivesHit: Boolean(hit && (hit === button || button.contains(hit))) };
  });
  assert.equal(idleSendHit.receivesHit, true, 'Idle mobile Send missed its center hit test');
  await capture(page, 'after-idle-typing-320x640');
  await page.locator('#ainourSend').tap();
  await page.waitForFunction(() =>
    document.querySelector('#ainourThread')?.textContent.includes('The mock response confirms text remains available during voice.')
  );
  await page.waitForFunction(() => document.querySelector('#ainourInput')?.value === '');
  await visible(page, '[data-ainour="mode-voice"]');
  await hidden(page, '#ainourSend');
  report.interactions.push({ name: 'idle mobile microphone/send switching', send: idleSendHit });

  // Sending a reply can leave the transcript expanded. Start geometry and
  // sheet checks from a known collapsed state.
  if (await page.locator('#ainourPanel').isVisible()) {
    await page.locator('#ainourPanel [data-ainour="minimize"]').tap();
    await hidden(page, '#ainourPanel');
  }

  const phase23 = {
    routeGeometry: [],
    keyboardSimulation: [],
    conversation: {},
    accessibility: {}
  };
  const foundationProfiles = [
    profiles[0], profiles[3], profiles[5], profiles[6],
    profiles[8], profiles[9], profiles[10], profiles[11]
  ];
  const surfaces = [
    { route: '/home', scroller: '#cardStage .os-card.pos-0 .card-body' },
    { route: '/me', scroller: '#aboutMeContent' },
    { route: '/me/brain', scroller: '#aboutMeContent' },
    { route: '/journey/sales', scroller: '#aboutRight' },
    { route: '/contact', scroller: '#contactPanel' },
    { route: '/projects/safiy', scroller: '#project' },
    { route: '/projects/safiy/flow', scroller: '.pw-flow-viewport' }
  ];
  const setProfile = async (profile) => {
    await page.setViewportSize({ width: profile.width, height: profile.height });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: profile.insets || { top: 0, bottom: 0, left: 0, right: 0 }
    });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(40);
  };
  for (const profile of foundationProfiles) {
    await setProfile(profile);
    for (const surface of surfaces) {
      await routeTo(page, surface.route);
      if (surface.route === '/projects/safiy/flow') {
        await page.locator('#projectFlow [data-flow-view-toggle="map"]').tap();
        await page.waitForFunction(() => document.querySelector('#projectFlow')?.dataset.view === 'map');
      }
      const geometry = await page.evaluate(({ profile, route, selector }) => {
        const target = document.querySelector(selector);
        if (target && route !== '/projects/safiy/flow') {
          target.scrollTop = target.scrollHeight;
        }
        const dock = document.querySelector('#ainourPill')?.getBoundingClientRect();
        const viewport = {
          width: innerWidth,
          height: innerHeight,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth
        };
        return {
          profile,
          route,
          viewport,
          scroller: target ? {
            selector,
            clientWidth: target.clientWidth,
            scrollWidth: target.scrollWidth,
            clientHeight: target.clientHeight,
            scrollHeight: target.scrollHeight,
            scrollTop: target.scrollTop,
            maxScrollTop: Math.max(0, target.scrollHeight - target.clientHeight),
            overflowY: getComputedStyle(target).overflowY,
            overflowX: getComputedStyle(target).overflowX
          } : null,
          dock: dock ? { top: dock.top, bottom: dock.bottom, height: dock.height } : null,
          flowViewport: route === '/projects/safiy/flow' && target ? {
            clientWidth: target.clientWidth,
            scrollWidth: target.scrollWidth,
            overflowX: getComputedStyle(target).overflowX,
            horizontalPanIsInternal: target.scrollWidth > target.clientWidth &&
              ['auto', 'scroll'].includes(getComputedStyle(target).overflowX)
          } : null
        };
      }, { profile: profile.name, route: surface.route, selector: surface.scroller });
      assert.ok(geometry.viewport.documentWidth <= geometry.viewport.width + 1,
        `${profile.name} ${surface.route}: document has horizontal overflow ${JSON.stringify(geometry.viewport)}`);
      assert.ok(geometry.viewport.bodyWidth <= geometry.viewport.width + 1,
        `${profile.name} ${surface.route}: body has horizontal overflow ${JSON.stringify(geometry.viewport)}`);
      assert.ok(geometry.scroller, `${profile.name} ${surface.route}: expected content scroller ${surface.scroller}`);
      if (geometry.scroller && surface.route !== '/projects/safiy/flow') {
        assert.ok(geometry.scroller.scrollTop >= geometry.scroller.maxScrollTop - 1,
          `${profile.name} ${surface.route}: content scroller did not reach its end`);
      }
      phase23.routeGeometry.push(geometry);
      if (surface.route === '/home' && profile.name === '320x640') await capture(page, 'phase23-home-320x640');
      if (surface.route === '/journey/sales' && profile.name === '820x1180-tablet') {
        await capture(page, 'phase23-journey-tablet-820x1180');
      }
      if (surface.route === '/projects/safiy' && profile.name === '1180x820-tablet-landscape') {
        await capture(page, 'phase23-project-tablet-landscape-1180x820');
      }
      if (surface.route === '/projects/safiy/flow') {
        assert.ok(geometry.flowViewport.horizontalPanIsInternal,
          `${profile.name}: workflow viewport did not retain its own scroll region`);
      }
    }
  }

  await setProfile(profiles[0]);
  await routeTo(page, '/home');
  await toggle.tap();
  await visible(page, '#ainourPanel');
  assert.equal(await input.evaluate(element => document.activeElement === element), false,
    'Opening the conversation sheet should not focus the composer');
  await input.tap();
  await page.waitForFunction(() => document.activeElement === document.querySelector('#ainourInput'));
  const openSheet = await page.evaluate(() => {
    const pill = document.querySelector('#ainourPill');
    const panel = document.querySelector('#ainourPanel');
    const input = document.querySelector('#ainourInput');
    const collapse = panel.querySelector('[data-ainour="minimize"]');
    const thread = document.querySelector('#ainourThread');
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, bottom: rect.bottom };
    };
    return {
      sheet: pill.dataset.sheet,
      dock: box(pill),
      panel: box(panel),
      input: box(input),
      inputFont: getComputedStyle(input).fontSize,
      inputLabel: input.getAttribute('aria-label'),
      collapseLabel: collapse.getAttribute('aria-label'),
      collapseTarget: box(collapse),
      zIndex: Number(getComputedStyle(pill).zIndex),
      hitTestInsidePanel: (() => {
        const rect=pill.getBoundingClientRect();
        const hit=document.elementFromPoint(rect.left+18,rect.top+18);
        return Boolean(hit&&pill.contains(hit));
      })(),
      expandedState: pill.querySelector('[data-ainour="mode-text"]').getAttribute('aria-expanded'),
      threadOverflowY: getComputedStyle(thread).overflowY,
      historyText: thread.textContent.includes('The mock response confirms text remains available during voice.')
    };
  });
  assert.equal(openSheet.sheet, 'true', 'Phone conversation did not switch to sheet mode');
  assert.ok(Number.parseFloat(openSheet.inputFont) >= 16, `Phone composer text is ${openSheet.inputFont}`);
  assert.equal(openSheet.inputLabel, 'Message Nupa', 'Phone composer has no accessible name');
  assert.equal(openSheet.collapseLabel, 'Collapse chat', 'Phone sheet collapse control has no accessible name');
  assert.ok(openSheet.collapseTarget.width >= 44 && openSheet.collapseTarget.height >= 44,
    'Phone sheet collapse control is smaller than a 44px touch target');
  assert.equal(openSheet.expandedState, 'true');
  assert.ok(openSheet.zIndex>340&&openSheet.hitTestInsidePanel,
    'The expanded Nupa sheet should paint above the page and receive hits before the underlying content');
  assert.equal(openSheet.threadOverflowY, 'auto', 'Conversation thread is not independently scrollable');
  assert.equal(openSheet.historyText, true, 'Conversation history did not survive the earlier collapse');
  await capture(page, 'phase23-conversation-sheet-320x640');

  await input.fill('Unfinished draft survives collapse and rotation');
  await input.press('Tab');
  const tabTarget = await page.evaluate(() => document.activeElement?.id || '');
  assert.equal(tabTarget, 'ainourSend', 'Keyboard tab order skipped the visible Send button');
  await input.focus();
  await page.evaluate(() => {
    const thread = document.querySelector('#ainourThread');
    for (let index = 0; index < 24; index += 1) {
      const message = document.createElement('div');
      message.className = 'ainour-msg ai';
      message.textContent = `Scrollable fixture message ${index + 1}. This local text only checks the thread scroll surface.`;
      thread.appendChild(message);
    }
    thread.scrollTop = 0;
  });
  const threadGeometry = await page.evaluate(() => {
    const thread = document.querySelector('#ainourThread');
    return {
      overflowY: getComputedStyle(thread).overflowY,
      clientHeight: thread.clientHeight,
      scrollHeight: thread.scrollHeight,
      initiallyAtTop: thread.scrollTop === 0
    };
  });
  assert.equal(threadGeometry.overflowY, 'auto');
  assert.ok(threadGeometry.scrollHeight > threadGeometry.clientHeight,
    'Conversation fixtures did not overflow the independent thread scroller');
  await page.evaluate(() => {
    const thread = document.querySelector('#ainourThread');
    thread.scrollTop = thread.scrollHeight;
  });
  phase23.conversation.thread = threadGeometry;

  const simulatedKeyboard = await page.evaluate(({ height, offsetTop }) => {
    const viewport = window.visualViewport;
    const originals = {};
    for (const [name, value] of Object.entries({ height, offsetTop })) {
      originals[name] = Object.getOwnPropertyDescriptor(viewport, name) || null;
      Object.defineProperty(viewport, name, {
        configurable: true,
        get: () => value
      });
    }
    window.__phase23ViewportDescriptors = originals;
    viewport.dispatchEvent(new Event('resize'));
    return { height: viewport.height, offsetTop: viewport.offsetTop, source: 'VisualViewport override in Chromium; no OS keyboard' };
  }, { height: 320, offsetTop: 0 });
  await page.waitForFunction(() => document.documentElement.dataset.virtualKeyboard === 'open');
  const keyboardGeometry = await page.evaluate(() => {
    const viewport = window.visualViewport;
    const pill = document.querySelector('#ainourPill').getBoundingClientRect();
    const composer = document.querySelector('#ainourInput').getBoundingClientRect();
    const send = document.querySelector('#ainourSend').getBoundingClientRect();
    const keyboardTop = viewport.offsetTop + viewport.height;
    return {
      visualViewport: { top: viewport.offsetTop, height: viewport.height, bottom: keyboardTop },
      sheet: { top: pill.top, bottom: pill.bottom, height: pill.height },
      composer: { top: composer.top, bottom: composer.bottom, font: getComputedStyle(document.querySelector('#ainourInput')).fontSize },
      send: { top: send.top, bottom: send.bottom, width: send.width, height: send.height },
      keyboardVisible: document.documentElement.dataset.virtualKeyboard
    };
  });
  assert.ok(keyboardGeometry.sheet.bottom <= keyboardGeometry.visualViewport.bottom,
    `Conversation sheet overlaps the simulated keyboard: ${JSON.stringify(keyboardGeometry)}`);
  assert.ok(keyboardGeometry.composer.bottom <= keyboardGeometry.visualViewport.bottom,
    'Composer is below the simulated keyboard');
  assert.ok(keyboardGeometry.send.bottom <= keyboardGeometry.visualViewport.bottom,
    'Send is below the simulated keyboard');
  assert.ok(Number.parseFloat(keyboardGeometry.composer.font) >= 16,
    'Composer text is below 16px during the keyboard simulation');
  await capture(page, 'phase23-keyboard-simulated-320x640');

  await page.evaluate(() => {
    const viewport = window.visualViewport;
    for (const [name, descriptor] of Object.entries(window.__phase23ViewportDescriptors || {})) {
      if (descriptor) Object.defineProperty(viewport, name, descriptor);
      else delete viewport[name];
    }
    viewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForFunction(() => document.documentElement.dataset.virtualKeyboard === 'closed');
  await input.blur();
  phase23.keyboardSimulation.push({ ...simulatedKeyboard, ...keyboardGeometry, dismissal: 'restored VisualViewport and blurred composer' });

  const rotatedProfile = profiles.find(({ name }) => name === '844x390-landscape');
  await setProfile(rotatedProfile);
  const rotatedDraft = await input.inputValue();
  assert.equal(rotatedDraft, 'Unfinished draft survives collapse and rotation',
    'Composer draft was lost during portrait-to-landscape rotation');
  const landscapeSheet = await page.evaluate(() => {
    const pill = document.querySelector('#ainourPill');
    const rect = pill.getBoundingClientRect();
    return {
      sheet: pill.dataset.sheet,
      viewport: [innerWidth, innerHeight],
      rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
      safeInsets: { left: 44, right: 44, bottom: 0 },
      draft: document.querySelector('#ainourInput').value
    };
  });
  assert.equal(landscapeSheet.sheet, 'true', 'Short landscape did not retain sheet mode');
  assert.ok(landscapeSheet.rect.left >= landscapeSheet.safeInsets.left);
  assert.ok(landscapeSheet.viewport[0] - landscapeSheet.rect.right >= landscapeSheet.safeInsets.right);
  await capture(page, 'phase23-conversation-landscape-844x390');
  await page.locator('#ainourPanel [data-ainour="minimize"]').tap();
  await hidden(page, '#ainourPanel');
  assert.equal(await input.inputValue(), rotatedDraft, 'Collapsing the sheet discarded the draft');
  await toggle.tap();
  await visible(page, '#ainourPanel');
  assert.equal(await input.inputValue(), rotatedDraft, 'Reopening the sheet discarded the draft');
  await page.locator('#ainourThread')
    .getByText('The mock response confirms text remains available during voice.', { exact: true })
    .first()
    .waitFor({ state: 'visible' });
  mockChatUnavailable=true;
  await input.fill('Check the unavailable status indicator.');
  await visible(page,'#ainourSend');
  await page.locator('#ainourSend').tap();
  await dockState(page,'service','unavailable');
  await page.locator('#ainourPanel [data-ainour="minimize"]').tap();
  await hidden(page,'#ainourPanel');
  const collapsedUnavailable=await page.evaluate(()=>{
    const pill=document.querySelector('#ainourPill');
    const outer=getComputedStyle(pill);
    const status=pill.querySelector('.ainour-status-icon');
    return {
      conversation:pill.dataset.conversation,
      service:pill.dataset.service,
      borderColor:outer.borderTopColor,
      backgroundColor:outer.backgroundColor,
      boxShadow:outer.boxShadow,
      statusColor:getComputedStyle(status).backgroundColor,
      statusTitle:status.title
    };
  });
  assert.equal(collapsedUnavailable.conversation,'minimized');
  assert.equal(collapsedUnavailable.service,'unavailable');
  assert.ok(['transparent','rgba(0, 0, 0, 0)'].includes(collapsedUnavailable.borderColor),
    `Unavailable feedback added a second outer box: ${JSON.stringify(collapsedUnavailable)}`);
  assert.equal(collapsedUnavailable.backgroundColor,'rgba(0, 0, 0, 0)');
  assert.equal(collapsedUnavailable.boxShadow,'none');
  assert.equal(collapsedUnavailable.statusColor,'rgb(255, 184, 92)',
    'An unavailable Nupa service should use an orange status dot');
  assert.equal(collapsedUnavailable.statusTitle,'Nupa is unavailable');
  report.interactions.push({ name:'collapsed composer uses an orange dot when chat is unavailable', ...collapsedUnavailable });
  phase23.conversation.sheet = openSheet;
  phase23.conversation.keyboard = keyboardGeometry;
  phase23.conversation.rotation = landscapeSheet;
  phase23.accessibility = {
    composerLabel: openSheet.inputLabel,
    collapseLabel: openSheet.collapseLabel,
    collapseTarget: openSheet.collapseTarget,
    sendReceivesTabFocus: tabTarget === 'ainourSend',
    inputFont: openSheet.inputFont,
    threadIndependentlyScrollable: threadGeometry.overflowY === 'auto' && threadGeometry.scrollHeight > threadGeometry.clientHeight
  };

  report.phase23 = phase23;
  assert.deepEqual(report.pageErrors, []);
  assert.deepEqual(report.unexpectedRequests, []);
  report.apiRequests = [...new Set(report.apiRequests)].sort();
  await writeFile(join(output, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Mobile mock checks passed across ${profiles.length} viewports; report: ${join(output, 'measurements.json')}`);
  await context.close();
}

try {
  await main();
} finally {
  await browser?.close();
  await rm(fixtureDir, { recursive: true, force: true });
}
