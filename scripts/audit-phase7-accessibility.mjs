// Local manual-equivalent accessibility audit: keyboard, focus, dialog
// semantics, zoom/reflow, reduced motion and conservative contrast sampling.
// It is not a screen-reader or physical-device acceptance run.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

const output = resolve(process.env.PHASE7_A11Y_RESULTS || 'dist/audit/phase7');
const port = Number(process.env.PHASE7_A11Y_PORT || 8796);
const base = `http://127.0.0.1:${port}`;
const dist = resolve('dist');
const report = { checks: [], failures: [], manualContrast: [], pageErrors: [] };
const check = (name, pass, detail = {}) => {
  report.checks.push({ name, pass: Boolean(pass), detail });
  if (!pass) report.failures.push(name);
};

const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', dist],
  { stdio: ['ignore', 'pipe', 'pipe'] });
const waitForServer = async () => {
  const started = Date.now();
  while (Date.now() - started < 15_000) {
    try { const response = await fetch(`${base}/index.html`); if (response.ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Local static server did not start');
};

let browser;
try {
  await mkdir(output, { recursive: true });
  await waitForServer();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.route('https://api.nourchkair.com/**', async (route) => {
    const url = new URL(route.request().url());
    const headers = {
      'access-control-allow-origin': base,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, x-owner-token, x-prototype-key'
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const body = url.pathname === '/api/owner'
      ? { ownerToken: 'phase7-a11y-owner' }
      : url.pathname === '/api/meta'
        ? { flags: { assistant_enabled: false, text_enabled: false, live_enabled: false }, voiceGateway: false }
        : {};
    return route.fulfill({ status: 200, headers, json: body });
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => report.pageErrors.push(error.message));
  const ready = async () => {
    await page.waitForFunction(() => Boolean(document.querySelector('[data-explore="independent"]')));
    const intro = page.locator('[data-explore="independent"]');
    if (await intro.isVisible().catch(() => false)) await intro.click();
    await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 5_000 })
      .catch(() => {});
  };
  const noHorizontalOverflow = async (name) => {
    const geometry = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth
    }));
    check(name, geometry.documentWidth <= geometry.viewportWidth + 1, geometry);
  };

  await page.goto(`${base}/index.html#/home`);
  await ready();

  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  check('skip link moves focus to main content', await page.evaluate(() =>
    ['mainContent', 'main'].includes(document.activeElement?.id) || document.activeElement?.tagName === 'MAIN'));

  const tabStops = [];
  await page.locator('body').focus();
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    tabStops.push(await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return { tag: 'BODY' };
      const style = getComputedStyle(element);
      return {
        tag: element.tagName,
        id: element.id,
        text: (element.getAttribute('aria-label') || element.textContent || '').trim().slice(0, 80),
        visible: element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0,
        focusVisible: style.outlineStyle !== 'none' || style.outlineWidth !== '0px' || style.boxShadow !== 'none'
      };
    }));
  }
  const controlStops = tabStops.filter((stop) => !['BODY', 'MAIN'].includes(stop.tag));
  check('keyboard tab path reaches visible controls with focus treatment',
    controlStops.length >= 8 && controlStops.every((stop) => stop.visible && stop.focusVisible), tabStops);

  await page.evaluate(() => { location.hash = '#/professional-overview'; });
  await page.waitForFunction(() => document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'false');
  await page.screenshot({ path: resolve(output, 'quick-view-desktop.jpg'), type: 'jpeg', quality: 80 });
  check('Quick View is an accessible modal dialog', await page.evaluate(() => {
    const dialog = document.querySelector('#visitorBrief');
    const title = document.querySelector('#visitorBriefTitle');
    return dialog?.getAttribute('role') === 'dialog' && dialog?.getAttribute('aria-modal') === 'true' &&
      dialog?.getAttribute('aria-labelledby') === 'visitorBriefTitle' && title?.tagName === 'H1';
  }));
  await page.waitForFunction(() => document.activeElement?.id === 'visitorBriefTitle');
  check('Quick View focuses its heading', await page.evaluate(() => document.activeElement?.id === 'visitorBriefTitle'));

  let trapped = true;
  for (let index = 0; index < 15; index += 1) {
    await page.keyboard.press('Tab');
    if (!await page.evaluate(() => document.querySelector('#visitorBrief')?.contains(document.activeElement))) {
      trapped = false;
      break;
    }
  }
  check('Quick View traps keyboard focus inside the dialog', trapped);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'true');
  await page.waitForTimeout(700);
  check('Escape closes Quick View and returns focus outside the dialog', await page.evaluate(() =>
    !document.querySelector('#visitorBrief')?.contains(document.activeElement)));

  for (const [name, width, height] of [['200% zoom equivalent', 720, 450], ['400% zoom equivalent', 360, 225]]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${base}/index.html#/home`);
    await ready();
    await noHorizontalOverflow(`${name}: home reflows without horizontal overflow`);
    await page.evaluate(() => { location.hash = '#/professional-overview'; });
    await page.waitForFunction(() => document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'false');
    await page.screenshot({ path: resolve(output, `${name.includes('200') ? 'quick-view-720x450' : 'quick-view-360x225'}.jpg`), type: 'jpeg', quality: 80 });
    await noHorizontalOverflow(`${name}: Quick View reflows without horizontal overflow`);
    const quickView = await page.evaluate(() => {
      const content = document.querySelector('#visitorBriefContent');
      return { contentWidth: content?.scrollWidth || 0, clientWidth: content?.clientWidth || 0 };
    });
    check(`${name}: Quick View content has no horizontal scroll`, quickView.contentWidth <= quickView.clientWidth + 1, quickView);
    await page.keyboard.press('Escape');
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/index.html#/home`);
  await ready();
  check('reduced motion is honored by the browser context', await page.evaluate(() =>
    matchMedia('(prefers-reduced-motion: reduce)').matches));
  await page.waitForTimeout(600);
  const runningAnimations = await page.evaluate(() => document.getAnimations()
    .filter((animation) => animation.playState === 'running').length);
  report.reducedMotionRunningAnimations = runningAnimations;

  await page.evaluate(() => { location.hash = '#/professional-overview'; });
  await page.waitForFunction(() => document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'false');
  const contrast = await page.evaluate(() => {
    const parse = (value) => {
      const match = String(value).match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    };
    const luminance = ({ r, g, b }) => {
      const channel = (value) => {
        const v = value / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const ratio = (a, b) => {
      const l1 = luminance(a), l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const opaqueBackground = (element) => {
      let current = element;
      while (current) {
        const style = getComputedStyle(current);
        const background = parse(style.backgroundColor);
        if (background && background.a === 1) return background;
        if (style.backgroundImage !== 'none' || (background && background.a > 0)) return null;
        current = current.parentElement;
      }
      return null;
    };
    const selectors = [
      '#visitorBriefTitle', '.visitor-brief-positioning', '.visitor-brief-proof',
      '.visitor-brief-button--primary', '.visitor-brief-section p', '.visitor-brief-source'
    ];
    return selectors.flatMap((selector) => {
      const element = document.querySelector(selector);
      if (!element) return [];
      const style = getComputedStyle(element);
      const foreground = parse(style.color);
      const background = opaqueBackground(element);
      if (!foreground || foreground.a < 1 || !background) return [{ selector, manual: true }];
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      return [{ selector, manual: false, ratio: Number(ratio(foreground, background).toFixed(2)), large }];
    });
  });
  report.manualContrast = contrast.filter(({ manual }) => manual);
  const contrastFailures = contrast.filter(({ manual, ratio, large }) => !manual && ratio < (large ? 3 : 4.5));
  check('sampled solid-background Quick View text meets contrast thresholds',
    contrastFailures.length === 0, contrastFailures);

  let axeIncomplete = null;
  let axeViolations = null;
  try {
    const axe = JSON.parse(await readFile(resolve('dist/audit/accessibility/report.json'), 'utf8'));
    axeViolations = axe.states.reduce((sum, state) => sum + (state.violationCount || 0), 0);
    axeIncomplete = axe.states.reduce((sum, state) => sum + (state.incomplete || [])
      .reduce((nodes, rule) => nodes + (rule.nodes || []).length, 0), 0);
  } catch {}
  report.axeViolations = axeViolations;
  report.axeIncompleteContrastFindings = axeIncomplete;
  check('axe audit has no reported violations', axeViolations === 0, { axeViolations });
  check('no page errors during manual-equivalent audit', report.pageErrors.length === 0, report.pageErrors);

  await writeFile(resolve(output, 'manual-accessibility.json'),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), boundary: 'Local headless keyboard/zoom/contrast/semantics; not screen-reader or physical-device acceptance.', ...report }, null, 2)}\n`);
  console.log(JSON.stringify({ checks: report.checks.length, failures: report.failures, manualContrast: report.manualContrast, axeIncomplete, reducedMotionRunningAnimations: runningAnimations }, null, 2));
  assert.deepEqual(report.failures, []);
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
