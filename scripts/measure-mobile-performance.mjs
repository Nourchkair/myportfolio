// Reproducible, mocked cold-load lab check for Phase 2.7. No provider calls.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { brotliCompressSync, constants as zlibConstants } from 'node:zlib';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dist = resolve(process.env.MOBILE_PERF_DIST || 'dist');
const output = resolve(process.env.MOBILE_PERF_OUTPUT || 'results/mobile-phase27/baseline');
const runs = Math.max(1, Number(process.env.MOBILE_PERF_RUNS || 3));
const viewport = { width: 390, height: 844 };
const network = { latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 };
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8'
};

function createStaticServer() {
  return createServer(async (request, response) => {
    try {
      await new Promise(resolveLatency => setTimeout(resolveLatency, network.latency));
      const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const file = resolve(dist, relative);
      assert.ok(file.startsWith(`${dist}${sep}`), 'Refusing a path outside dist');
      const body = await readFile(file);
      const type = mimeTypes[extname(file).toLowerCase()] || 'application/octet-stream';
      const compressible = /^(text\/|application\/(javascript|json|xml))/.test(type);
      const acceptsBrotli = request.headers['accept-encoding']?.includes('br');
      const content = compressible && acceptsBrotli
        ? brotliCompressSync(body, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 } })
        : body;
      response.writeHead(200, {
        'content-type': type,
        'content-length': content.length,
        ...(content !== body ? { 'content-encoding': 'br', vary: 'accept-encoding' } : {}),
        'cache-control': 'no-store'
      });
      response.end(content);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
    }
  });
}

const server = createStaticServer();
await new Promise((resolveListen, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolveListen);
});
const address = server.address();
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
const report = {
  label: process.env.MOBILE_PERF_LABEL || 'baseline',
  generatedAt: new Date().toISOString(),
  methodology: {
    source: 'local dist build served with Brotli for text assets',
    viewport,
    cpuSlowdown: 4,
    ...network,
    cache: 'disabled',
    providerResponses: 'mocked; no provider calls'
  },
  runs: [],
  pageErrors: [],
  unexpectedRequests: []
};

try {
  for (let index = 0; index < runs; index += 1) {
    const context = await browser.newContext({
      viewport,
      screen: viewport,
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block'
    });
    await context.route('http://127.0.0.1:8789/**', async route => {
      const request = route.request();
      const headers = {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'content-type, x-owner-token, x-prototype-key',
        'content-type': 'application/json'
      };
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const url = new URL(request.url());
      const body = url.pathname === '/api/owner'
        ? { ownerToken: `mock-mobile-perf-${index}` }
        : url.pathname === '/api/meta'
          ? {
              flags: { assistant_enabled: true, text_enabled: true, live_enabled: true },
              voiceGateway: false,
              voiceAllowance: { remainingMs: 600_000, resetsAt: Date.now() + 3_600_000 }
            }
          : {};
      return route.fulfill({ status: 200, headers, json: body });
    });
    await context.route('https://**/*', async route => {
      report.unexpectedRequests.push(route.request().url());
      await route.abort();
    });

    const page = await context.newPage();
    page.on('pageerror', error => report.pageErrors.push(`run-${index + 1}: ${error.message}`));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      // Chromium exempts loopback from its configured RTT; the test server
      // applies the documented 150 ms response latency to each cold request.
      latency: 0,
      downloadThroughput: network.downloadThroughput,
      uploadThroughput: network.uploadThroughput,
      connectionType: 'cellular3g'
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      const result = { lcp: null, fcp: null, cls: 0, longTasks: [] };
      Object.defineProperty(window, '__mobilePerf', { value: result, configurable: false });
      try {
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (entry.entryType === 'largest-contentful-paint') {
              result.lcp = {
                startTime: entry.startTime,
                size: entry.size,
                tag: entry.element?.tagName || null,
                id: entry.element?.id || null,
                className: typeof entry.element?.className === 'string' ? entry.element.className : null
              };
            }
            if (entry.entryType === 'paint' && entry.name === 'first-contentful-paint') {
              result.fcp = entry.startTime;
            }
            if (entry.entryType === 'layout-shift' && !entry.hadRecentInput) result.cls += entry.value;
            if (entry.entryType === 'longtask') result.longTasks.push(entry.duration);
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (entry.entryType === 'paint' && entry.name === 'first-contentful-paint') {
              result.fcp = entry.startTime;
            }
            if (entry.entryType === 'layout-shift' && !entry.hadRecentInput) result.cls += entry.value;
            if (entry.entryType === 'longtask') result.longTasks.push(entry.duration);
          }
        }).observe({ entryTypes: ['paint', 'layout-shift', 'longtask'] });
      } catch {}
    });

    const started = Date.now();
    await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    const choice = page.locator('[data-explore="independent"]');
    await choice.waitFor({ state: 'visible', timeout: 60_000 });
    await choice.click({ trial: true, timeout: 10_000 });
    const introReady = await page.evaluate(() => performance.now());
    await choice.click({ timeout: 10_000 });
    await page.waitForFunction(() => document.body.classList.contains('ready'), { timeout: 10_000 });
    await page.waitForFunction(() => performance.getEntriesByType('navigation')[0]?.loadEventEnd > 0, { timeout: 60_000 });
    await page.waitForTimeout(250);
    const details = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0];
      const resources = performance.getEntriesByType('resource').map(entry => ({
        name: new URL(entry.name).pathname,
        initiatorType: entry.initiatorType,
        transferSize: entry.transferSize,
        decodedBodySize: entry.decodedBodySize,
        duration: entry.duration
      }));
      return {
        fcp: window.__mobilePerf.fcp,
        lcp: window.__mobilePerf.lcp,
        lcpTime: window.__mobilePerf.lcp?.startTime ?? null,
        cls: window.__mobilePerf.cls,
        longTasks: window.__mobilePerf.longTasks,
        load: navigation?.loadEventEnd || 0,
        ttfb: navigation?.responseStart || 0,
        requestCount: resources.length,
        transfer: resources.reduce((sum, item) => sum + item.transferSize, 0),
        decoded: resources.reduce((sum, item) => sum + item.decodedBodySize, 0),
        resources,
        largestResources: [...resources].sort((a, b) => b.transferSize - a.transferSize).slice(0, 8)
      };
    });
    report.runs.push({
      name: `cold-${index + 1}`,
      introReady,
      elapsedWallClock: Date.now() - started,
      ...details
    });
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}

const sorted = key => report.runs.map(run => run[key]).filter(Number.isFinite).sort((a, b) => a - b);
const median = key => sorted(key)[Math.floor(sorted(key).length / 2)] ?? null;
report.summary = Object.fromEntries(['introReady', 'fcp', 'lcpTime', 'load', 'ttfb', 'requestCount', 'transfer', 'decoded'].map(key => [
  key,
  { median: median(key), values: report.runs.map(run => run[key] ?? null) }
]));

await mkdir(output, { recursive: true });
const outputFile = resolve(output, 'measurements.json');
await writeFile(outputFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Cold-load runs complete (${runs}); report: ${outputFile}`);
console.log(JSON.stringify({
  summary: report.summary,
  pageErrors: report.pageErrors,
  unexpectedRequests: report.unexpectedRequests
}, null, 2));
assert.equal(report.pageErrors.length, 0, 'Cold-load run produced a page error');
assert.equal(report.unexpectedRequests.length, 0, 'Cold-load run attempted an external request');
