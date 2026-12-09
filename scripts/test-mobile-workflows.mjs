// Touch-first workflow regressions, including Phase 2.6 contextual/presentation checks. All API and network requests are mocked.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { PROJECTS } from '../src/data/projects.js';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = resolve(process.env.MOBILE_WORKFLOW_RESULTS || 'results/mobile-phase25');
const dist = resolve('dist');
const portfolio = 'https://portfolio.test';
const apiOrigin = 'https://api.nourchkair.com';
const profiles = [
  { name: 'phone-320x640', width: 320, height: 640, insets: { top: 0, right: 0, bottom: 0, left: 0 } },
  { name: 'phone-390x844', width: 390, height: 844, insets: { top: 47, right: 0, bottom: 34, left: 0 } },
  { name: 'short-landscape-844x390', width: 844, height: 390, insets: { top: 0, right: 44, bottom: 0, left: 44 } },
  { name: 'tablet-820x1180', width: 820, height: 1180, insets: { top: 24, right: 0, bottom: 20, left: 0 } },
  { name: 'tablet-landscape-1180x820', width: 1180, height: 820, insets: { top: 0, right: 24, bottom: 0, left: 24 } },
  { name: 'desktop-1440x900', width: 1440, height: 900, touch: false, insets: { top: 0, right: 0, bottom: 0, left: 0 } }
];
const report = { profiles: [], workflowChecks: [], pageErrors: [], unexpectedRequests: [] };
let browser;

async function main() {
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    for (const profile of profiles) {
      const context = await browser.newContext({
        viewport: { width: profile.width, height: profile.height },
        screen: { width: profile.width, height: profile.height },
        isMobile: profile.touch !== false,
        hasTouch: profile.touch !== false,
        deviceScaleFactor: 1,
        reducedMotion: 'reduce'
      });
      await context.addInitScript(() => localStorage.setItem('nour-os-scene', '3'));
      await context.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin === portfolio) {
          const file = resolve(dist, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
          assert.ok(file.startsWith(`${dist}${sep}`), `Unexpected local path ${url.pathname}`);
          return route.fulfill({ path: file }).catch(() => route.fulfill({ status: 404 }));
        }
        if (url.origin !== apiOrigin) {
          report.unexpectedRequests.push(request.url());
          return route.abort();
        }
        const headers = {
          'access-control-allow-origin': portfolio,
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'content-type, x-owner-token, x-prototype-key'
        };
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        const json = (body, status = 200) => route.fulfill({ status, headers, json: body });
        if (url.pathname === '/api/owner') return json({ ownerToken: 'mock-phase25-owner' });
        if (url.pathname === '/api/meta') return json({
          flags: { assistant_enabled: true, text_enabled: true, live_enabled: true },
          voiceGateway: false,
          voiceAllowance: { remainingMs: 600_000, resetsAt: Date.now() + 3_600_000 }
        });
        return json({});
      });

      const page = await context.newPage();
      page.setDefaultTimeout(8_000);
      page.on('pageerror', error => report.pageErrors.push(`${profile.name}: ${error.message}`));
      const cdp = await context.newCDPSession(page);
      await page.goto(`${portfolio}/`);
      await page.locator('[data-explore="independent"]').click();
      await page.waitForFunction(() => document.body.classList.contains('ready'));
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profile.insets });
      await page.waitForTimeout(120);

      const revealInsideSteps = async selector => page.evaluate((query) => {
        const target = document.querySelector(query);
        const steps = target?.closest('.pw-flow-steps-view');
        if (!target || !steps) return false;
        const stepsRect = steps.getBoundingClientRect();
        const barBottom = document.querySelector('#projectFlow .pw-flow-bar')?.getBoundingClientRect().bottom || stepsRect.top;
        const dockTop = document.getElementById('ainourPill')?.getBoundingClientRect().top || innerHeight;
        const top = Math.max(stepsRect.top + 8, barBottom + 8);
        const bottom = Math.min(stepsRect.bottom - 8, dockTop - 8);
        const rect = target.getBoundingClientRect();
        let delta = 0;
        if (rect.top < top) delta = rect.top - top;
        else if (rect.bottom > bottom) delta = rect.bottom - bottom;
        if (delta) steps.scrollTop = Math.max(0, Math.min(steps.scrollHeight - steps.clientHeight, steps.scrollTop + delta));
        return true;
      }, selector);
      const tapVisible = async locator => {
        const box = await locator.boundingBox();
        assert.ok(box && box.width > 1 && box.height > 1, 'Expected a visible interaction target');
        if (profile.touch === false) await locator.click();
        else await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      };
      const waitForDisclosure = async (projectId, nodeId, expanded) => {
        const selector = `#projectFlow .pw-flow-step-toggle[data-flow-node="${nodeId}"]`;
        await page.waitForFunction(({ selector, expanded }) =>
          document.querySelector(selector)?.getAttribute('aria-expanded') === String(expanded),
        { selector, expanded }).catch(async error => {
          const state = await page.evaluate(query => {
            const button = document.querySelector(query);
            const label = button?.querySelector('.pw-flow-step-expand');
            const details = button?.getAttribute('aria-controls') && document.getElementById(button.getAttribute('aria-controls'));
            return {
              expanded: button?.getAttribute('aria-expanded'),
              active: button?.classList.contains('is-active'),
              label: label?.textContent,
              labelRect: label?.getBoundingClientRect().toJSON(),
              detailsHidden: details?.hidden,
              route: window.NourOS?.getStatus().route
            };
          }, selector);
          throw new Error(`${profile.name}/${projectId}/${nodeId}: disclosure did not become ${expanded}: ${JSON.stringify(state)}; ${error.message}`);
        });
      };

      const profileReport = { name: profile.name, viewport: { width: profile.width, height: profile.height }, projects: [], contextualChecks: [] };
      for (const project of PROJECTS) {
        const flow = project.flow;
        assert.ok(flow, `${project.id} is missing workflow data`);
        const route = `/projects/${project.id}/flow`;
        await page.evaluate(next => { location.hash = next; }, route);
        await page.waitForFunction(next => window.NourOS?.getStatus().route === next, route);
        await page.locator('#projectFlow').waitFor({ state: 'visible' });
        if (profile.touch === false) {
          await page.waitForFunction(() => document.querySelector('#projectFlow')?.dataset.view === 'map');
          const edge = flow.connections[0];
          assert.ok(edge, `${project.id} is missing a desktop test connection`);
          const source = page.locator(`#projectFlow .pw-flow-map-view .pw-flow-node[data-flow-node="${edge.from}"]`);
          await source.scrollIntoViewIfNeeded();
          await source.click();
          const nodeRoute = `${route}/${edge.from}`;
          await page.waitForFunction(next => window.NourOS?.getStatus().route === next, nodeRoute);
          assert.equal(await page.locator('#ainourContextHint, [data-ainour="ask-context"]').count(), 0,
            `${profile.name}/${project.id}: the removed contextual prompt is still mounted`);
          const mapPresentation = await page.evaluate(async ({ projectId, from, to }) => {
            const canvas = document.querySelector('#projectFlow .pw-flow-map-view .pw-flow-canvas');
            const space = document.querySelector('#projectFlow .pw-flow-map-space');
            const scale = () => Number((parseFloat(space.style.width) / canvas.offsetWidth).toFixed(4));
            const scaleBefore = scale();
            const actions = [
              { type: 'zoomToElement', targetId: `flow-node:${projectId}:${to}`, scale: 1.4 },
              { type: 'traceConnection', projectId, from, to },
              { type: 'traceWorkflow', projectId, mode: 'branch', nodeIds: [from, to] }
            ];
            const results = [];
            for (const action of actions) results.push(await window.NourOS.applyPresentationAction(action));
            const state = {
              view: document.querySelector('#projectFlow')?.dataset.view,
              scaleBefore,
              scaleAfter: scale(),
              route: window.NourOS.getStatus().route
            };
            await window.NourOS.applyPresentationAction({ type: 'clearVisualEffects' });
            return { results: results.map(({ ok, result }) => ({ ok, result })), state };
          }, { projectId: project.id, from: edge.from, to: edge.to });
          assert.equal(mapPresentation.state.view, 'map', `${profile.name}/${project.id}: presentation cue changed the desktop Map view`);
          assert.equal(mapPresentation.state.route, nodeRoute);
          assert.ok(mapPresentation.results.every(result => result.ok),
            `${profile.name}/${project.id}: desktop Map presentation failed: ${JSON.stringify(mapPresentation)}`);
          profileReport.contextualChecks.push(
            { type: 'context-prompt-removed', targetId: `flow-node:${project.id}:${edge.from}` },
            { type: 'presentation-preserves-map', ...mapPresentation }
          );
          await page.screenshot({ path: resolve(output, `${profile.name}-${project.id}-map.png`), animations: 'disabled' });
          profileReport.projects.push({
            project: project.id,
            nodes: flow.nodes.length,
            connections: flow.connections.length,
            selectedNode: edge.from,
            map: mapPresentation.state
          });
          continue;
        }
        await page.waitForFunction(() => document.querySelector('#projectFlow')?.dataset.view === 'steps');

        const graph = await page.evaluate(() => {
          const root = document.querySelector('#projectFlow');
          const steps = root.querySelector('[data-flow-surface="steps"]');
          const links = [...steps.querySelectorAll('[data-flow-link-from][data-flow-link-to]')]
            .map(link => `${link.dataset.flowLinkFrom}->${link.dataset.flowLinkTo}`);
          const rect = element => {
            const box = element.getBoundingClientRect();
            return { x: box.x, y: box.y, width: box.width, height: box.height, bottom: box.bottom };
          };
          const view = document.querySelector('[data-flow-view-toggle="steps"]');
          return {
            view: root.dataset.view,
            nodeIds: [...steps.querySelectorAll('.pw-flow-step-toggle')].map(node => node.dataset.flowNode),
            links: [...new Set(links)].sort(),
            viewButton: rect(view),
            returnButton: rect(root.querySelector('.pw-flow-back')),
            viewSwitch: rect(root.querySelector('.pw-flow-view-switch')),
            projectTitle: rect(root.querySelector('.pw-flow-project-title')),
            stepScrollWidth: steps.scrollWidth,
            stepClientWidth: steps.clientWidth,
            stepPaddingBottom: parseFloat(getComputedStyle(steps).paddingBottom),
            projectBar: rect(document.querySelector('#project .pw-bar')),
            flowBar: rect(root.querySelector('.pw-flow-bar')),
            flowStage: rect(root.querySelector('#projectFlowStage')),
            stepsRect: rect(steps),
            scrollY,
            intro: steps.querySelector('.pw-flow-steps-intro')?.innerText || ''
          };
        });
        assert.equal(graph.view, 'steps', `${profile.name}/${project.id}: touch entry should use Steps view`);
        assert.deepEqual(graph.nodeIds, flow.nodes.map(node => node.id), `${profile.name}/${project.id}: workflow node coverage/order changed`);
        const expectedLinks = [...new Set(flow.connections.map(connection => `${connection.from}->${connection.to}`))].sort();
        assert.deepEqual(graph.links, expectedLinks, `${profile.name}/${project.id}: Steps view must expose only declared graph connections`);
        assert.match(graph.intro, /neighboring cards are not implied to be connected/i);
        assert.ok(graph.stepScrollWidth <= graph.stepClientWidth + 1, `${profile.name}/${project.id}: Steps view overflows horizontally`);
        assert.ok(graph.stepPaddingBottom >= 110, `${profile.name}/${project.id}: Steps view does not reserve space above the Nupa dock`);
        if (profile.width <= 560 || profile.name === 'short-landscape-844x390') {
          assert.ok(graph.returnButton && graph.viewSwitch &&
            Math.abs((graph.returnButton.y + graph.returnButton.height / 2) -
              (graph.viewSwitch.y + graph.viewSwitch.height / 2)) <= 3,
          `${profile.name}/${project.id}: Back and Steps/Map should share a compact row (${JSON.stringify({ back: graph.returnButton, switch: graph.viewSwitch, heading: graph.projectTitle, bar: graph.flowBar })})`);
          assert.ok(graph.projectTitle && graph.projectTitle.y >= graph.returnButton.bottom - 1,
            `${profile.name}/${project.id}: project title should sit beneath the control row`);
        }

        const edge = flow.connections[0];
        const nodeTargetId = `flow-node:${project.id}:${edge.from}`;
        const nodeTarget = await page.evaluate(id => {
          const target = window.NourOS.getPresentationTarget(id);
          const trigger = document.querySelector(`#projectFlow .pw-flow-steps-view [data-flow-node="${id.split(':').slice(2).join(':')}"]`);
          const selected = window.NourOS.getTargetForElement(trigger);
          return { target: target && { id: target.id, kind: target.kind }, selected };
        }, nodeTargetId);
        assert.equal(nodeTarget.target?.id, nodeTargetId, `${profile.name}/${project.id}: Nupa semantic node target missing`);
        assert.equal(nodeTarget.target?.kind, 'flow-node');
        assert.equal(nodeTarget.selected?.id, nodeTargetId, `${profile.name}/${project.id}: selected step lost its semantic target`);
        const nupaSource = await page.evaluate(async id => {
          const result = await window.NourOS.applyPresentationAction({ type: 'highlightElement', targetId: id });
          await window.NourOS.applyPresentationAction({ type: 'clearVisualEffects' });
          return result;
        }, nodeTargetId);
        assert.equal(nupaSource.ok, true, `${profile.name}/${project.id}: Nupa could not navigate to an offscreen Steps node`);

        const source = page.locator(`#projectFlow .pw-flow-steps-view .pw-flow-step-toggle[data-flow-node="${edge.from}"]`);
        const disclosureLabel = source.locator('.pw-flow-step-expand');
        await revealInsideSteps(`#projectFlow .pw-flow-steps-view .pw-flow-step-toggle[data-flow-node="${edge.from}"]`);
        if (await source.getAttribute('aria-expanded') === 'true') {
          await tapVisible(disclosureLabel);
          await waitForDisclosure(project.id, edge.from, false);
        }
        await tapVisible(disclosureLabel);
        await waitForDisclosure(project.id, edge.from, true);
        assert.equal(await page.locator('.pw-flow-step-collapse').count(), 0,
          `${profile.name}/${project.id}: the separate explanation button is still mounted`);
        assert.match(await disclosureLabel.innerText(), /Hide explanation/i,
          `${profile.name}/${project.id}: expanded disclosure does not expose its toggle label`);
        await tapVisible(disclosureLabel);
        await waitForDisclosure(project.id, edge.from, false);
        assert.equal(await page.locator(`#projectFlowStepDetails-${project.id}-${edge.from}`).evaluate(element => element.hidden), true,
          `${profile.name}/${project.id}: disclosure label did not collapse the explanation`);
        await tapVisible(disclosureLabel);
        await waitForDisclosure(project.id, edge.from, true);
        profileReport.contextualChecks.push({ type: 'context-prompt-removed', targetId: nodeTargetId });
        const linkSelector = `#projectFlow .pw-flow-step-link[data-flow-link-from="${edge.from}"][data-flow-link-to="${edge.to}"]`;
        await revealInsideSteps(linkSelector);
        await page.waitForTimeout(250);
        await page.locator(linkSelector).first().tap();
        const selectedAfterLink = await page.evaluate(() => ({
          active: document.querySelector('#projectFlow .pw-flow-steps-view .pw-flow-step-toggle.is-active')?.dataset.flowNode || null,
          route: window.NourOS?.getStatus().route || null,
          projectScroll: document.getElementById('project')?.scrollTop,
          canvasScroll: document.querySelector('#project .pw-canvas')?.scrollTop,
          link: (() => {
            const element = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
            return { tag: element?.tagName, className: String(element?.className || '') };
          })()
        }));
        assert.equal(selectedAfterLink.active, edge.to, `${profile.name}/${project.id}: touch link tap did not select ${edge.to} (${JSON.stringify(selectedAfterLink)})`);
        await page.waitForFunction(next => window.NourOS?.getStatus().route === next, `${route}/${edge.to}`);
        assert.equal(await page.locator('#ainourContextHint, [data-ainour="ask-context"]').count(), 0,
          `${profile.name}/${project.id}: a workflow-link tap mounted the removed prompt`);
        profileReport.contextualChecks.push({ type: 'link-no-prompt', targetId: `flow-link:${project.id}:${edge.from}->${edge.to}` });
        const selectedLayout = await page.evaluate(() => {
          const box = selector => {
            const element = document.querySelector(selector);
            if (!element) return null;
            const rect = element.getBoundingClientRect();
            return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, bottom: rect.bottom };
          };
          return {
            scrollY,
            projectBar: box('#project .pw-bar'),
            flowBar: box('#projectFlow .pw-flow-bar'),
            project: box('#project'),
            shell: box('#project .pw-shell'),
            canvas: box('#project .pw-canvas'),
            stage: box('#projectFlowStage'),
            steps: box('#projectFlow .pw-flow-steps-view'),
            selectedStep: box('#projectFlow .pw-flow-step-toggle.is-active'),
            scrolls: {
              project: document.getElementById('project').scrollTop,
              canvas: document.querySelector('#project .pw-canvas').scrollTop,
              steps: document.querySelector('#projectFlow .pw-flow-steps-view').scrollTop
            }
          };
        });
        await page.screenshot({ path: resolve(output, `${profile.name}-${project.id}-steps.png`) });

        const nupaHighlight = await page.evaluate(async id => {
          const result = await window.NourOS.applyPresentationAction({ type: 'highlightElement', targetId: id });
          await window.NourOS.applyPresentationAction({ type: 'clearVisualEffects' });
          return result;
        }, `flow-node:${project.id}:${edge.to}`);
        assert.equal(nupaHighlight.ok, true, `${profile.name}/${project.id}: Nupa could not target a Steps node`);

        const stepPresentation = await page.evaluate(async ({ projectId, from, to }) => {
          const actions = [
            { type: 'zoomToElement', targetId: `flow-node:${projectId}:${to}`, scale: 1.4 },
            { type: 'traceConnection', projectId, from, to },
            { type: 'traceWorkflow', projectId, mode: 'branch', nodeIds: [from, to] }
          ];
          const results = [];
          for (const action of actions) results.push(await window.NourOS.applyPresentationAction(action));
          const state = {
            view: document.querySelector('#projectFlow')?.dataset.view,
            route: window.NourOS.getStatus().route,
            activeNode: document.querySelector('#projectFlow .pw-flow-steps-view .pw-flow-step-toggle.is-active')?.dataset.flowNode || null
          };
          await window.NourOS.applyPresentationAction({ type: 'clearVisualEffects' });
          return { results: results.map(({ ok, result }) => ({ ok, result })), state };
        }, { projectId: project.id, from: edge.from, to: edge.to });
        assert.equal(stepPresentation.state.view, 'steps',
          `${profile.name}/${project.id}: narration effects forced the visitor from Steps into Map`);
        assert.ok(stepPresentation.results.every(result => result.ok),
          `${profile.name}/${project.id}: Steps presentation cue failed: ${JSON.stringify(stepPresentation)}`);
        profileReport.contextualChecks.push({ type: 'presentation-preserves-steps', ...stepPresentation });

        await tapVisible(page.locator('#projectFlow [data-flow-view-toggle="map"]'));
        await page.waitForFunction(() => document.querySelector('#projectFlow')?.dataset.view === 'map');
        await page.waitForFunction(nodeId => {
          return document.querySelector('#projectFlow .pw-flow-map-view .pw-flow-node.is-active')?.dataset.flowNode === nodeId;
        }, edge.to);
        await page.waitForFunction(() => {
          const space=document.querySelector('#projectFlow .pw-flow-map-space');
          const canvas=document.querySelector('#projectFlow .pw-flow-map-view .pw-flow-canvas');
          return space?.style.width&&canvas?.dataset.layout;
        });
        const initialMap = await page.evaluate(() => {
          const viewport=document.getElementById('projectFlowViewport');
          const space=document.querySelector('#projectFlow .pw-flow-map-space');
          const canvas=document.querySelector('#projectFlow .pw-flow-map-view .pw-flow-canvas');
          return {
            layout:canvas.dataset.layout,
            width:parseFloat(space.style.width),
            height:parseFloat(space.style.height),
            viewportWidth:viewport.clientWidth,
            scrollWidth:viewport.scrollWidth,
            nodes:[...canvas.querySelectorAll('.pw-flow-node')].map(node=>{
              const rect=node.getBoundingClientRect();
              return {id:node.dataset.flowNode,left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};
            })
          };
        });
        assert.equal(initialMap.layout,'wide',`${profile.name}/${project.id}: mobile Map should restore the horizontal workflow`);
        assert.ok(initialMap.width>initialMap.height,`${profile.name}/${project.id}: horizontal Map should be wider than it is tall`);
        const mapNeedsHorizontalScroll = initialMap.width > initialMap.viewportWidth + 1;
        assert.equal(initialMap.scrollWidth > initialMap.viewportWidth + 1, mapNeedsHorizontalScroll,
          `${profile.name}/${project.id}: horizontal overflow should match the map’s measured width: ${JSON.stringify(initialMap)}`);
        assert.ok(Math.max(...initialMap.nodes.map(node=>node.left))-Math.min(...initialMap.nodes.map(node=>node.left))>100,
          `${profile.name}/${project.id}: workflow nodes did not preserve their horizontal positions`);
        if(profile.name==='phone-390x844'&&project.id==='acquisition'){
          await page.screenshot({path:resolve(output,`${profile.name}-${project.id}-horizontal-map-initial.png`)});
        }
        await tapVisible(page.locator('#projectFlow [data-flow-zoom="fit"]'));
        await page.waitForTimeout(40);
        const mapBefore = await page.evaluate(() => {
          const viewport = document.getElementById('projectFlowViewport');
          const space = document.querySelector('#projectFlow .pw-flow-map-space');
          const canvas = document.querySelector('#projectFlow .pw-flow-canvas');
          const zoom = document.querySelector('#projectFlow [data-flow-zoom="in"]');
          const fit = document.querySelector('#projectFlow [data-flow-zoom="fit"]');
          const fitRect=fit.getBoundingClientRect();
          const fitHit=document.elementFromPoint(fitRect.left+fitRect.width/2,fitRect.top-4);
          return {
            touchAction: getComputedStyle(viewport).touchAction,
            width: parseFloat(space.style.width),
            height: parseFloat(space.style.height),
            zoomButtonHeight: zoom.getBoundingClientRect().height,
            fitButtonWidth: fit.getBoundingClientRect().width,
            fitTouchHit: Boolean(fitHit&&(fitHit===fit||fit.contains(fitHit))),
            fitVisible: getComputedStyle(fit).display !== 'none',
            layout: canvas.dataset.layout,
            nodePositions: [...canvas.querySelectorAll('.pw-flow-node')].map(node => {
              const rect = node.getBoundingClientRect();
              return { id: node.dataset.flowNode, left:rect.left,right:rect.right,top: rect.top, bottom: rect.bottom };
            })
          };
        });
        assert.equal(mapBefore.touchAction, 'none', `${profile.name}/${project.id}: touch gestures are not enabled on the map`);
        assert.ok(mapBefore.zoomButtonHeight >= 44, `${profile.name}/${project.id}: map zoom target is too small`);
        assert.equal(mapBefore.fitVisible, true, `${profile.name}/${project.id}: accessible Fit control is missing`);
        const compactFit=profile.touch!==false;
        assert.ok(compactFit
          ?mapBefore.fitButtonWidth>=34&&mapBefore.fitButtonWidth<40&&mapBefore.fitTouchHit
          :mapBefore.fitButtonWidth>=44&&mapBefore.fitButtonWidth<48,
        `${profile.name}/${project.id}: Fit should be visually compact with a retained touch target (${JSON.stringify(mapBefore)})`);
        assert.equal(mapBefore.layout, 'wide', `${profile.name}/${project.id}: mobile Map is not horizontal`);
        assert.ok(mapBefore.width > 0 && mapBefore.height > 0,
          `${profile.name}/${project.id}: Fit collapsed the horizontal map extent`);
        await page.screenshot({ path: resolve(output, `${profile.name}-${project.id}-map.png`) });
        await tapVisible(page.locator('#projectFlow [data-flow-zoom="in"]'));
        assert.equal(await page.locator('#ainourContextHint, [data-ainour="ask-context"]').count(), 0,
          `${profile.name}/${project.id}: map control mounted the removed contextual prompt`);

        const touchGestures = await page.evaluate(() => {
          const viewport = document.getElementById('projectFlowViewport');
          const canvas = document.querySelector('#projectFlow .pw-flow-canvas');
          const space = document.querySelector('#projectFlow .pw-flow-map-space');
          const pointer = (type, pointerId, x, y) => viewport.dispatchEvent(new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerId, pointerType: 'touch', isPrimary: pointerId === 101,
            clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1
          }));
          const rect = viewport.getBoundingClientRect();
          const startX = rect.left + rect.width * .55;
          const startY = rect.top + rect.height * .48;
          const beforePan = viewport.scrollLeft;
          const beforePanTop = viewport.scrollTop;
          pointer('pointerdown', 101, startX, startY);
          pointer('pointermove', 101, startX - 8, startY - 8);
          pointer('pointermove', 101, startX - 90, startY - 90);
          pointer('pointerup', 101, startX - 90, startY - 90);
          const afterPan = viewport.scrollLeft;
          const afterPanTop = viewport.scrollTop;
          const beforePinch = canvas.style.transform;
          const pinchX = rect.left + rect.width * .5;
          const pinchY = rect.top + rect.height * .45;
          pointer('pointerdown', 201, pinchX - 35, pinchY);
          pointer('pointerdown', 202, pinchX + 35, pinchY);
          pointer('pointermove', 201, pinchX - 75, pinchY);
          pointer('pointermove', 202, pinchX + 75, pinchY);
          pointer('pointerup', 201, pinchX - 75, pinchY);
          pointer('pointerup', 202, pinchX + 75, pinchY);
          return { beforePan, afterPan, beforePanTop, afterPanTop, beforePinch, afterPinch: canvas.style.transform, widthAfterPinch: parseFloat(space.style.width) };
        });
        assert.ok(
          touchGestures.afterPan !== touchGestures.beforePan || touchGestures.afterPanTop !== touchGestures.beforePanTop,
          `${profile.name}/${project.id}: one-finger map pan did not move the viewport (${JSON.stringify(touchGestures)})`
        );
        assert.notEqual(touchGestures.afterPinch, touchGestures.beforePinch, `${profile.name}/${project.id}: two-finger pinch did not zoom the map`);
        assert.ok(touchGestures.widthAfterPinch > mapBefore.width, `${profile.name}/${project.id}: pinch did not update map extent`);
        assert.equal(await page.locator('#ainourContextHint, [data-ainour="ask-context"]').count(), 0,
          `${profile.name}/${project.id}: a map gesture mounted the removed contextual prompt`);
        profileReport.contextualChecks.push({ type: 'map-pan-pinch-no-prompt' });

        const mapPresentation = await page.evaluate(async ({ projectId, from, to }) => {
          const canvas = document.querySelector('#projectFlow .pw-flow-map-view .pw-flow-canvas');
          const space = document.querySelector('#projectFlow .pw-flow-map-space');
          const scale = () => Number((parseFloat(space.style.width) / canvas.offsetWidth).toFixed(4));
          const scaleBefore = scale();
          const actions = [
            { type: 'zoomToElement', targetId: `flow-node:${projectId}:${to}`, scale: 1.4 },
            { type: 'traceConnection', projectId, from, to },
            { type: 'traceWorkflow', projectId, mode: 'branch', nodeIds: [from, to] }
          ];
          const results = [];
          for (const action of actions) results.push(await window.NourOS.applyPresentationAction(action));
          const state = {
            view: document.querySelector('#projectFlow')?.dataset.view,
            scaleBefore,
            scaleAfter: scale(),
            route: window.NourOS.getStatus().route
          };
          await window.NourOS.applyPresentationAction({ type: 'clearVisualEffects' });
          return { results: results.map(({ ok, result }) => ({ ok, result })), state };
        }, { projectId: project.id, from: edge.from, to: edge.to });
        assert.equal(mapPresentation.state.view, 'map',
          `${profile.name}/${project.id}: Map presentation cue forced the visitor to another view`);
        assert.ok(mapPresentation.state.scaleAfter >= mapPresentation.state.scaleBefore - 0.001,
          `${profile.name}/${project.id}: Map narration unexpectedly zoomed out after visitor zoom: ${JSON.stringify(mapPresentation)}`);
        assert.ok(mapPresentation.state.scaleAfter <= mapPresentation.state.scaleBefore * 1.181 + 0.001,
          `${profile.name}/${project.id}: Map narration exceeded the conservative zoom increment: ${JSON.stringify(mapPresentation)}`);
        assert.ok(mapPresentation.results.every(result => result.ok),
          `${profile.name}/${project.id}: Map presentation cue failed: ${JSON.stringify(mapPresentation)}`);
        profileReport.contextualChecks.push({ type: 'presentation-preserves-map', ...mapPresentation });

        await tapVisible(page.locator('#projectFlow [data-flow-view-toggle="steps"]'));
        await page.waitForFunction(() => document.querySelector('#projectFlow')?.dataset.view === 'steps');
        const retained = await page.evaluate(nodeId => {
          const node = document.querySelector(`#projectFlow .pw-flow-steps-view .pw-flow-step-toggle[data-flow-node="${nodeId}"]`);
          return {
            view: document.querySelector('#projectFlow')?.dataset.view,
            active: node?.classList.contains('is-active'),
            expanded: node?.getAttribute('aria-expanded') === 'true',
            selected: [...document.querySelectorAll('#projectFlow [data-flow-node].is-active')].map(item => item.dataset.flowNode),
            open: [...document.querySelectorAll('#projectFlow .pw-flow-step-toggle[aria-expanded="true"]')].map(item => item.dataset.flowNode)
          };
        }, edge.to);
        assert.equal(retained.active, true, `${profile.name}/${project.id}: selection was lost after Map → Steps (${JSON.stringify(retained)})`);
        assert.equal(retained.expanded, true, `${profile.name}/${project.id}: expanded explanation was lost after Map → Steps`);

        const finalMeasure = await page.evaluate(() => ({
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: innerWidth,
          stepsWidth: document.querySelector('.pw-flow-steps-view').scrollWidth,
          stepClientWidth: document.querySelector('.pw-flow-steps-view').clientWidth,
          nupaDock: (() => {
            const dock = document.getElementById('ainourPill');
            if (!dock) return null;
            const box = dock.getBoundingClientRect();
            return { x: box.x, y: box.y, width: box.width, height: box.height, visible: Boolean(box.width && box.height) };
          })()
        }));
        assert.ok(finalMeasure.documentWidth <= finalMeasure.viewportWidth + 1, `${profile.name}/${project.id}: page has horizontal overflow`);
        assert.ok(finalMeasure.stepsWidth <= finalMeasure.stepClientWidth + 1, `${profile.name}/${project.id}: Steps view has horizontal overflow`);
        profileReport.projects.push({
          project: project.id,
          nodes: graph.nodeIds.length,
          connections: expectedLinks.length,
          selectedNode: edge.to,
          steps: graph,
          selectedLayout,
          map: mapBefore,
          gestures: touchGestures,
          final: finalMeasure
        });
      }
      report.profiles.push(profileReport);
      await context.close();
    }
  } finally {
    if (browser) await browser.close();
  }
  assert.deepEqual(report.pageErrors, [], 'Browser page errors were reported');
  assert.deepEqual(report.unexpectedRequests, [], 'Unexpected network requests were made');
  await writeFile(resolve(output, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Mobile workflow checks passed: ${report.profiles.length} profiles, ${report.workflowChecks.length || report.profiles.reduce((n, p) => n + p.projects.length, 0)} project-profile cases, ${report.pageErrors.length} page errors, ${report.unexpectedRequests.length} unexpected requests.`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
