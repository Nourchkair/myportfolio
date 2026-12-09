// Representative WCAG axe scan at 390×844. API and portfolio data are local/mocked.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, sep, join } from 'node:path';
import { PAGES_HEADERS } from './pages-headers.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dist = resolve(process.env.MOBILE_A11Y_DIST || 'dist');
const output = resolve(process.env.MOBILE_A11Y_OUTPUT || 'dist/audit/accessibility');
const axeSource = resolve(process.env.AXE_SOURCE || 'node_modules/axe-core/axe.min.js');
const axeText = await readFile(axeSource, 'utf8');
const portfolio = 'https://portfolio.test';
const apiOrigin = 'https://api.nourchkair.com';
const viewport = { width: 390, height: 844 };
const consent = JSON.stringify({
  version: '2026-12-08-v2.1',
  age18: true,
  terms: true,
  privacy: true,
  acceptedAction: 'lets_explore',
  acceptedAt: new Date(0).toISOString()
});
const report = {
  generatedAt: new Date().toISOString(),
  sourceRevision: process.env.MOBILE_A11Y_REVISION || 'working-tree',
  axeVersion: '4.14.1',
  viewport,
  standards: 'axe-core rules tagged WCAG 2.0/2.1/2.2 A/AA plus best-practice',
  mock: 'All API/provider requests are intercepted; no provider calls.',
  states: [],
  pageErrors: [],
  unexpectedRequests: []
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
try {
  const context = await browser.newContext({
    viewport,
    screen: viewport,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    serviceWorkers: 'block'
  });
  await context.addInitScript(value => {
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__nourCspViolations ||= [];
      window.__nourCspViolations.push({
        directive: event.violatedDirective,
        blockedURI: event.blockedURI
      });
    });
    localStorage.setItem('nour-os-scene', '3');
    localStorage.setItem('ainour:consent', value);
  }, consent);
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === portfolio) {
      if (url.pathname === '/__test/axe-core.js') {
        return route.fulfill({
          status: 200,
          body: axeText,
          contentType: 'application/javascript',
          headers: PAGES_HEADERS
        });
      }
      const relative = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
      const file = resolve(dist, relative);
      assert.ok(file.startsWith(`${dist}${sep}`), `Refusing path outside dist: ${url.pathname}`);
      try {
        return await route.fulfill({ path: file, headers: PAGES_HEADERS });
      } catch {
        return route.fulfill({ status: 404, body: 'Not found' });
      }
    }
    if (url.origin === apiOrigin) {
      report.mockRequests ||= [];
      report.mockRequests.push({ method: request.method(), path: url.pathname });
      const headers = {
        'access-control-allow-origin': portfolio,
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'content-type, x-owner-token, x-prototype-key'
      };
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const json = (body, status = 200) => route.fulfill({ status, headers, json: body });
      if (url.pathname === '/api/owner') return json({ ownerToken: 'mock-mobile-a11y-owner' });
      if (url.pathname === '/api/meta') return json({
        flags: { assistant_enabled: true, text_enabled: true, live_enabled: true },
        voiceGateway: false,
        voiceAllowance: { remainingMs: 600_000, resetsAt: Date.now() + 3_600_000 }
      });
      if (url.pathname === '/api/session' && request.method() === 'POST') {
        return json({ session: { id: 'mock-mobile-a11y-session', messages: [] } });
      }
      if (url.pathname === '/api/chat' && request.method() === 'POST') {
        return json({
          sessionId: 'mock-mobile-a11y-session',
          locale: 'en',
          actions: [],
          reply: Array.from({ length: 36 }, (_, index) =>
            `Accessibility fixture paragraph ${index + 1}: this longer mocked answer creates a realistically scrollable conversation thread for keyboard and assistive-technology checks.`
          ).join('\n\n')
        });
      }
      if (url.pathname.startsWith('/api/session/')) {
        return json({ session: { id: 'mock-mobile-a11y-session', messages: [] } });
      }
      return json({});
    }
    report.unexpectedRequests.push(request.url());
    return route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', error => report.pageErrors.push(error.message));
  await page.goto(`${portfolio}/`, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-explore="independent"]').click();
  await page.waitForFunction(() => document.body.classList.contains('ready'));
  await page.addScriptTag({ url: `${portfolio}/__test/axe-core.js` });

  const scan = async (name, routePath = null, screenshot = false) => {
    if (routePath) {
      await page.evaluate(path => { location.hash = path; }, routePath);
      await page.waitForFunction(path => window.NourOS?.getStatus().route === path, routePath);
      await page.waitForTimeout(180);
    }
    const result = await page.evaluate(async () => {
      const { violations, incomplete } = await window.axe.run(document, {
        runOnly: {
          type: 'tag',
          values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
        }
      });
      const simplify = items => items.map(item => ({
        id: item.id,
        impact: item.impact,
        help: item.help,
        description: item.description,
        nodes: item.nodes.map(node => ({
          target: node.target,
          failureSummary: node.failureSummary
        }))
      }));
      return {
        violations: simplify(violations),
        incomplete: simplify(incomplete)
      };
    });
    const state = {
      name,
      route: await page.evaluate(() => window.NourOS?.getStatus().route || location.hash),
      violationCount: result.violations.reduce((sum, item) => sum + item.nodes.length, 0),
      ruleCount: result.violations.length,
      violations: result.violations,
      incomplete: result.incomplete
    };
    report.states.push(state);
    if (screenshot) {
      await page.screenshot({
        path: join(output, `${name}.png`),
        fullPage: false,
        animations: 'disabled'
      });
    }
  };

  await mkdir(output, { recursive: true });
  await scan('home', null, true);
  await scan('me', '/me');
  await scan('journey', '/journey/sales', true);
  await scan('project', '/projects/safiy', true);
  await scan('flow', '/projects/safiy/flow/capture', true);
  await page.locator('#ainourPill [data-ainour="mode-text"]').click();
  if (await page.locator('#ainourConsentBtn').isVisible().catch(() => false)) {
    await page.locator('#ainourConsentBtn').click();
  }
  await page.waitForFunction(() => !document.querySelector('#ainourBody')?.hidden, { timeout: 10_000 });
  await page.locator('#ainourInput').fill('Please describe the project flow.');
  await page.locator('#ainourSend').click();
  await page.getByText(/Accessibility fixture paragraph 36/).waitFor({ state: 'visible' });
  await scan('chat', null, true);
  report.cspViolations = await page.evaluate(() => window.__nourCspViolations || []);
  await context.close();
} finally {
  await browser.close();
}

const totals = report.states.reduce((summary, state) => {
  summary.rules += state.ruleCount;
  summary.nodes += state.violationCount;
  for (const violation of state.violations) {
    const current = summary.byRule[violation.id] || { impact: violation.impact, occurrences: 0, states: [] };
    current.occurrences += violation.nodes.length;
    current.states.push(state.name);
    summary.byRule[violation.id] = current;
  }
  return summary;
}, { rules: 0, nodes: 0, byRule: {} });
report.summary = totals;
const outputFile = resolve(output, 'report.json');
await writeFile(outputFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Axe scans complete across ${report.states.length} states; report: ${outputFile}`);
console.log(JSON.stringify({
  summary: report.summary,
  pageErrors: report.pageErrors,
  unexpectedRequests: report.unexpectedRequests
}, null, 2));
assert.equal(report.pageErrors.length, 0, 'Accessibility scan produced a page error');
assert.equal(report.unexpectedRequests.length, 0, 'Accessibility scan attempted an unmocked request');
assert.deepEqual(report.cspViolations, [], 'Accessibility scan triggered a Content Security Policy violation');
assert.equal(report.summary.nodes, 0, 'Axe found WCAG A/AA or best-practice violations in the scoped states');
