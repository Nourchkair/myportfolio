// Phase 2.6 contextual capture and follow-up checks. All provider traffic is mocked.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep, join } from 'node:path';
import { PROJECTS } from '../src/data/projects.js';
import { normalizePortfolioContext } from '../ai-nour/src/knowledge/context.js';
import { buildContextDelta } from '../src/ai-nour/context-delta.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = resolve(process.env.NUPA_CONTEXT_RESULTS || 'results/mobile-phase26/context');
const dist = resolve('dist');
const portfolio = 'https://portfolio.test';
const apiOrigin = 'https://api.nourchkair.com';
const profiles = [
  { name: 'phone-320x640', width: 320, height: 640, mobile: true, insets: { top: 0, right: 0, bottom: 0, left: 0 } },
  { name: 'phone-landscape-844x390', width: 844, height: 390, mobile: true, insets: { top: 0, right: 44, bottom: 0, left: 44 } },
  { name: 'tablet-820x1180', width: 820, height: 1180, mobile: true, insets: { top: 24, right: 0, bottom: 20, left: 0 } },
  { name: 'desktop-1440x900', width: 1440, height: 900, mobile: false, insets: { top: 0, right: 0, bottom: 0, left: 0 } }
];
const project = PROJECTS.find(({ id }) => id === 'safiy');
assert.ok(project?.flow?.nodes?.length, 'Safiy workflow fixture is missing');
const contextNode = project.flow.nodes[1] || project.flow.nodes[0];
const scopedContext = normalizePortfolioContext({
  section: 'projects',
  route: '/projects/safiy/flow/knowledge',
  projectId: 'safiy',
  projectView: 'flow',
  nodeId: 'knowledge',
  interaction: {
    selection: { text: 'stale selected text', route: '/projects/h2ops/flow', targetId: 'flow-detail:h2ops:request' },
    hover: { label: 'stale hover', route: '/projects/h2ops/flow', targetId: 'flow-node:h2ops:request' },
    click: { label: 'Connect knowledge', route: '/projects/safiy/flow/knowledge', targetId: 'flow-node:safiy:knowledge' },
    scroll: { surface: 'workflow steps', route: '/projects/h2ops/flow', y: 700, percent: 100 },
    activeScrollContainer: { id: 'projectFlow', surface: 'workflow steps', route: '/projects/h2ops/flow' },
    recent: [
      { type: 'hover', label: 'new pointer hover', route: '/projects/safiy/flow/knowledge', targetId: 'flow-node:safiy:continuous' },
      { type: 'scroll', label: 'Connect knowledge', surface: 'workflow steps', route: '/projects/safiy/flow/knowledge', targetId: 'flow-node:safiy:knowledge' },
      { type: 'click', label: 'Connect knowledge', route: '/projects/safiy/flow/knowledge', targetId: 'flow-node:safiy:knowledge' }
    ]
  }
});
assert.equal(scopedContext.interaction.selection, null, 'server context normalization retained a selection from another route');
assert.equal(scopedContext.interaction.hover, null, 'server context normalization retained a hover from another route');
assert.equal(scopedContext.interaction.scroll, null, 'server context normalization retained scroll state from another route');
assert.equal(scopedContext.interaction.activeScrollContainer, null, 'server context normalization retained an active scroller from another route');
assert.equal(scopedContext.interaction.click.targetId, 'flow-node:safiy:knowledge');
const scopedDelta = buildContextDelta({
  section: 'projects',
  route: '/projects/safiy/flow/knowledge',
  project: { id: 'safiy', title: 'Safiy-Agent', view: 'flow', nodeId: 'knowledge', nodeTitle: 'Connect knowledge' },
  interaction: scopedContext.interaction,
  now: Date.now()
});
assert.match(scopedDelta.text, /scroll: flow-node:safiy:knowledge/i);
assert.doesNotMatch(scopedDelta.text, /hover:|new pointer hover|stale/);
const report = { serverContextRouteFiltering: true, profiles: [], chatRequests: [], pageErrors: [], unexpectedRequests: [] };
let browser;

const activate = async (page, locator, mobile) => {
  if (mobile) await locator.tap();
  else await locator.click();
};
const assertNoContextPrompt = async (page, label) => {
  assert.equal(await page.locator('#ainourContextHint, [data-ainour="ask-context"], [data-ainour="dismiss-context"]').count(), 0,
    `${label}: removed contextual prompt UI is still mounted`);
};
const sendFollowup = async (page, mobile, message) => {
  await page.locator('#ainourInput').fill(message);
  const send = page.locator('#ainourSend');
  await send.waitFor({ state: 'visible' });
  const response = page.waitForResponse(result =>
    new URL(result.url()).pathname === '/api/chat' && result.request().method() === 'POST'
  );
  await activate(page, send, mobile);
  await response;
};

async function main() {
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  for (const profile of profiles) {
    const context = await browser.newContext({
      viewport: { width: profile.width, height: profile.height },
      screen: { width: profile.width, height: profile.height },
      isMobile: profile.mobile,
      hasTouch: profile.mobile,
      deviceScaleFactor: 1,
      reducedMotion: 'reduce'
    });
    await context.addInitScript(() => localStorage.setItem('nour-os-scene', '3'));
    await context.route('**/*', async (route) => {
      const request = route.request();
      const { origin, pathname } = new URL(request.url());
      if (origin === portfolio) {
        const file = resolve(dist, `.${pathname === '/' ? '/index.html' : pathname}`);
        assert.ok(file.startsWith(`${dist}${sep}`), `Unexpected local path ${pathname}`);
        return route.fulfill({ path: file }).catch(() => route.fulfill({ status: 404 }));
      }
      if (origin !== apiOrigin) {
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
      const body = request.method() === 'POST' ? request.postDataJSON() : null;
      if (pathname === '/api/owner') return json({ ownerToken: `mock-context-owner-${profile.name}` });
      if (pathname === '/api/meta') return json({
        flags: { assistant_enabled: true, text_enabled: true, live_enabled: false },
        voiceGateway: false,
        voiceAllowance: { remainingMs: 0, resetsAt: Date.now() + 60_000 }
      });
      if (pathname === '/api/session') return json({
        session: { id: `context-session-${profile.name}`, locale: body?.locale || 'en', messages: [] }
      });
      if (pathname.startsWith('/api/session/')) return json({
        session: { id: `context-session-${profile.name}`, locale: 'en', messages: [] }
      });
      if (pathname === '/api/chat') {
        report.chatRequests.push({
          profile: profile.name,
          message: body?.message,
          portfolioContext: body?.portfolioContext
        });
        return json({
          sessionId: `context-session-${profile.name}`,
          locale: 'en',
          reply: 'Mock contextual answer.',
          actions: []
        });
      }
      return json({}, 404);
    });

    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    page.on('pageerror', (error) => report.pageErrors.push(`${profile.name}: ${error.message}`));
    const cdp = await context.newCDPSession(page);
    const revealInsideSteps = async (locator) => locator.evaluate((element) => {
      const surface = element.closest('.pw-flow-steps-view');
      if (!surface) return false;
      const surfaceRect = surface.getBoundingClientRect();
      const barBottom = document.querySelector('#projectFlow .pw-flow-bar')?.getBoundingClientRect().bottom || surfaceRect.top;
      const dockTop = document.getElementById('ainourPill')?.getBoundingClientRect().top || innerHeight;
      const topLimit = Math.max(surfaceRect.top + 8, barBottom + 8);
      const bottomLimit = Math.min(surfaceRect.bottom - 8, dockTop - 8);
      const rect = element.getBoundingClientRect();
      let delta = 0;
      if (rect.top < topLimit) delta = rect.top - topLimit;
      else if (rect.bottom > bottomLimit) delta = rect.bottom - bottomLimit;
      if (delta) surface.scrollTop = Math.max(0, Math.min(surface.scrollHeight - surface.clientHeight, surface.scrollTop + delta));
      return true;
    });
    await page.goto(`${portfolio}/`);
    await activate(page, page.locator('[data-explore="independent"]'), profile.mobile);
    await page.waitForFunction(() => document.body.classList.contains('ready'));
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profile.insets });
    const modeText = page.locator('[data-ainour="mode-text"]');
    await activate(page, modeText, profile.mobile);
    await page.locator('#ainourConsentBtn').waitFor({ state: 'visible' });
    await activate(page, page.locator('#ainourConsentBtn'), profile.mobile);
    const betaKey = page.locator('#ainourKey');
    await betaKey.waitFor({ state: 'visible' });
    await betaKey.fill('mock-private-beta-key');
    await betaKey.press('Enter');
    await page.locator('#ainourBody').waitFor({ state: 'visible' });
    await page.locator('#ainourPanel [data-ainour="minimize"]').waitFor({ state: 'visible' });
    await activate(page, page.locator('#ainourPanel [data-ainour="minimize"]'), profile.mobile);
    await assertNoContextPrompt(page, profile.name);
    assert.equal(await page.locator('#ainourInput').getAttribute('placeholder'), 'Ask anything…');

    await page.evaluate((path) => { location.hash = path; }, '/projects/safiy/flow');
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/safiy/flow');
    await page.locator('#projectFlow').waitFor({ state: 'visible' });
    await page.waitForFunction(() => ['map', 'steps'].includes(document.querySelector('#projectFlow')?.dataset.view));
    if (profile.mobile && await page.locator('#projectFlow').getAttribute('data-view') !== 'steps') {
      await activate(page, page.locator('#projectFlow [data-flow-view-toggle="steps"]'), true);
      await page.waitForFunction(() => document.querySelector('#projectFlow')?.dataset.view === 'steps');
    }
    const node = profile.mobile
      ? page.locator(`#projectFlow .pw-flow-steps-view .pw-flow-step-toggle[data-flow-node="${contextNode.id}"]`)
      : page.locator(`#projectFlow .pw-flow-map-view .pw-flow-node[data-flow-node="${contextNode.id}"]`);
    if (profile.mobile) {
      await page.locator('.pw-flow-steps-view').evaluate(surface => { surface.scrollTop = surface.scrollHeight; });
      await page.waitForTimeout(300);
      const passiveHint = await page.evaluate(() => ({
        present: Boolean(document.querySelector('#ainourContextHint, [data-ainour="ask-context"]'))
      }));
      assert.equal(passiveHint.present, false,
        `${profile.name}: scrolling mounted the removed contextual prompt`);
      await node.evaluate(element => element.focus({ preventScroll: true }));
      await page.waitForTimeout(20);
      await assertNoContextPrompt(page, `${profile.name} keyboard focus`);
    }
    if (profile.mobile) await revealInsideSteps(node);
    else await node.scrollIntoViewIfNeeded();
    await page.waitForTimeout(280);
    const nodeHit = await node.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        hit: hit?.dataset?.flowNode || hit?.id || hit?.className || hit?.tagName,
        receivesHit: Boolean(hit && (hit === element || element.contains(hit)))
      };
    });
    assert.equal(nodeHit.receivesHit, true, `${profile.name}: target node is obstructed: ${JSON.stringify(nodeHit)}`);
    await activate(page, node, profile.mobile);
    const nodeRoute = `/projects/safiy/flow/${contextNode.id}`;
    await page.waitForFunction((path) => window.NourOS?.getStatus().route === path, nodeRoute)
      .catch(async (error) => {
        const state = await page.evaluate(() => ({
          route: window.NourOS?.getStatus().route,
          active: document.querySelector('#projectFlow .pw-flow-step-toggle.is-active')?.dataset.flowNode,
          expanded: document.querySelector('#projectFlow .pw-flow-step-toggle.is-active')?.getAttribute('aria-expanded'),
          prompt: Boolean(document.querySelector('#ainourContextHint, [data-ainour="ask-context"]'))
        }));
        throw new Error(`${profile.name}: tapped node did not navigate to its route: ${JSON.stringify(state)}; ${error.message}`);
      });
    const tapLabel = contextNode.title;
    await assertNoContextPrompt(page, profile.name);

    if (profile.name === 'phone-320x640') {
      await page.screenshot({ path: join(output, 'phone-step-no-context-prompt.png'), animations: 'disabled' });
    }
    let scrollSurface = '';
    if (profile.mobile) {
      await page.locator('.pw-flow-steps-view').evaluate((surface) => {
        surface.scrollTop = surface.scrollHeight;
      });
      await page.waitForTimeout(320);
      scrollSurface = await page.evaluate(() => window.NourOS?.getStatus().context.project?.view || '');
      assert.equal(scrollSurface, 'flow', `${profile.name}: workflow context was lost after scrolling`);
    }
    await sendFollowup(page, profile.mobile, 'Can you explain this?');
    await page.locator('#ainourThread').getByText('Mock contextual answer.', { exact: true }).waitFor({ state: 'visible' });
    const tapPayload = report.chatRequests.at(-1);
    assert.equal(tapPayload.message, 'Can you explain this?');
    assert.equal(tapPayload.portfolioContext.route, nodeRoute,
      `${profile.name}: contextual message did not retain the selected-node route`);
    assert.equal(tapPayload.portfolioContext.interaction.click.targetId, `flow-node:safiy:${contextNode.id}`,
      `${profile.name}: contextual message lost the semantic tap target`);
    assert.equal(tapPayload.portfolioContext.interaction.click.route, nodeRoute,
      `${profile.name}: click context was not rebound to the route it opened`);
    if (profile.mobile) {
      assert.equal(tapPayload.portfolioContext.interaction.hover, null,
        `${profile.name}: a touch pointer-over was misclassified as hover`);
    }
    if (profile.mobile) {
      assert.equal(tapPayload.portfolioContext.interaction.scroll.surface, 'workflow steps',
        `${profile.name}: text follow-up lost the active Steps scroll surface`);
      assert.equal(tapPayload.portfolioContext.interaction.recent[0].type, 'scroll',
        `${profile.name}: the latest settled scroll was not the current reference`);
    }

    await activate(page, page.locator('#ainourPanel [data-ainour="minimize"]'), profile.mobile);
    if (profile.mobile) {
      await activate(page, page.locator('#projectFlow [data-flow-view-toggle="map"]'), true);
      await page.waitForFunction(() => document.querySelector('#projectFlow')?.dataset.view === 'map');
      await activate(page, page.locator('#projectFlow [data-flow-view-toggle="steps"]'), true);
      await page.waitForFunction(() => document.querySelector('#projectFlow')?.dataset.view === 'steps');
    } else {
      await page.evaluate(() => { location.hash = '/projects/safiy'; });
      await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/safiy');
      await page.locator('#projectBrief .pw-overview-what .pw-overview-lead').first().waitFor({ state: 'visible' });
    }
    await activate(page, modeText, profile.mobile);
    await page.locator('#ainourThread').getByText('Mock contextual answer.', { exact: true }).first().waitFor({ state: 'visible' });
    await activate(page, page.locator('#ainourPanel [data-ainour="minimize"]'), profile.mobile);
    const selectionRoute = profile.mobile ? nodeRoute : '/projects/safiy';
    const selectedText = await page.evaluate(() => {
      const explanation = document.querySelector('#projectFlow .pw-flow-step-details:not([hidden]) .pw-flow-step-explanation');
      const source = explanation || document.querySelector('#projectBrief .pw-overview-what .pw-overview-lead');
      if (!source) return '';
      const range = document.createRange();
      range.selectNodeContents(source);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      return selection.toString().replace(/\s+/g, ' ').trim();
    });
    assert.ok(selectedText.length > 12, `${profile.name}: selected-text fixture is missing: ${JSON.stringify(await page.evaluate(() => ({
      flowView: document.querySelector('#projectFlow')?.dataset.view,
      tipHidden: document.querySelector('#projectFlowTip')?.hidden,
      tipText: document.querySelector('#projectFlowTip')?.textContent,
      overviewText: document.querySelector('#projectBrief .pw-overview-what .pw-overview-lead')?.textContent,
      activeNode: document.querySelector('#projectFlow .pw-flow-map-view .pw-flow-node.is-active')?.dataset.flowNode,
      route: window.NourOS?.getStatus().route
    })))}`);
    await page.waitForTimeout(120);
    await assertNoContextPrompt(page, `${profile.name} selected text`);
    if (profile.name === 'phone-320x640') {
      await page.screenshot({ path: join(output, 'phone-selected-text-no-prompt.png'), animations: 'disabled' });
    }
    await sendFollowup(page, profile.mobile, 'Can you explain this?');
    const selectionPayload = report.chatRequests.at(-1);
    assert.equal(selectionPayload.portfolioContext.interaction.selection.text, selectedText.slice(0, 500));
    const selectedTargetId = profile.mobile
      ? `flow-detail:safiy:${contextNode.id}`
      : await page.evaluate(() => window.NourOS.getTargetForElement(document.querySelector('#projectBrief .pw-overview-what .pw-overview-lead'))?.id || null);
    assert.equal(selectionPayload.portfolioContext.interaction.selection.targetId, selectedTargetId);
    assert.equal(selectionPayload.portfolioContext.interaction.selection.route, selectionRoute);
    assert.equal(selectionPayload.portfolioContext.route, selectionRoute);

    await activate(page, page.locator('#ainourPanel [data-ainour="minimize"]'), profile.mobile);
    await page.evaluate(() => { location.hash = '/projects/h2ops/flow'; });
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/h2ops/flow');
    await page.waitForTimeout(320);
    await assertNoContextPrompt(page, `${profile.name} after navigation`);
    const afterNavigation = await page.evaluate(() => ({
      route: window.NourOS?.getStatus().route,
      selectedText: String(window.getSelection()?.toString() || '')
    }));
    assert.equal(afterNavigation.route, '/projects/h2ops/flow');
    await sendFollowup(page, profile.mobile, 'What am I viewing now?');
    const routePayload = report.chatRequests.at(-1);
    assert.equal(routePayload.portfolioContext.route, '/projects/h2ops/flow');
    assert.equal(routePayload.portfolioContext.interaction.selection, null,
      `${profile.name}: route change retained stale selected text in Nupa context`);
    assert.equal(routePayload.portfolioContext.interaction.click, null,
      `${profile.name}: route change retained a click from the previous workflow`);
    await page.locator('#ainourThread').getByText('Mock contextual answer.', { exact: true }).first().waitFor({ state: 'visible' });
    const profileReport = {
      name: profile.name,
      viewport: [profile.width, profile.height],
      nodeRoute,
      tapLabel,
      scrollSurface,
      tapPayload: {
        message: tapPayload.message,
        route: tapPayload.portfolioContext.route,
        targetId: tapPayload.portfolioContext.interaction.click.targetId
      },
      selectionPreview: selectedText.slice(0, 76),
      selectedLength: selectedText.length,
      selectionTarget: selectionPayload.portfolioContext.interaction.selection.targetId,
      selectionRoute,
      afterNavigation,
      routePayload: {
        route: routePayload.portfolioContext.route,
        selection: routePayload.portfolioContext.interaction.selection,
        click: routePayload.portfolioContext.interaction.click
      },
      historySurvivedRouteAndViewSwitch: true
    };
    report.profiles.push(profileReport);
    await context.close();
  }
  assert.deepEqual(report.pageErrors, []);
  assert.deepEqual(report.unexpectedRequests, []);
  await writeFile(join(output, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Phase 2.6 contextual follow-up checks passed across ${profiles.length} layouts; report: ${join(output, 'report.json')}`);
}

try {
  await main();
} finally {
  await browser?.close();
}
