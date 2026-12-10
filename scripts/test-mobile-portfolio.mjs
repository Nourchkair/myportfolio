// Local responsive portfolio regression. All API requests are mocked.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { PAGES_HEADERS } from './pages-headers.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

const output = resolve(process.env.MOBILE_PORTFOLIO_RESULTS || 'dist/audit/mobile-portfolio');
const dist = resolve('dist');
const portfolio = 'https://portfolio.test';
const apiOrigin = 'https://api.nourchkair.com';
const report = { profiles: [], pages: [], projects: [], pageErrors: [], cspViolations: [], unexpectedRequests: [] };
const profiles = [
  { name: 'phone-390x844', width: 390, height: 844, insets: { top: 47, right: 0, bottom: 34, left: 0 } },
  { name: 'phone-320x640', width: 320, height: 640, insets: { top: 0, right: 0, bottom: 0, left: 0 } },
  { name: 'short-landscape-844x390', width: 844, height: 390, insets: { top: 0, right: 44, bottom: 0, left: 44 } },
  { name: 'tablet-820x1180', width: 820, height: 1180, insets: { top: 24, right: 0, bottom: 20, left: 0 } },
  { name: 'tablet-landscape-1180x820', width: 1180, height: 820, insets: { top: 0, right: 24, bottom: 0, left: 24 } }
];
const projects = ['acquisition', 'h2ops', 'communications', 'knowledge', 'safiy'];

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    const context = await browser.newContext({
      viewport: { width: profiles[0].width, height: profiles[0].height },
      screen: { width: profiles[0].width, height: profiles[0].height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
      reducedMotion: 'reduce'
    });
    await context.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        window.__nourCspViolations ||= [];
        window.__nourCspViolations.push({
          directive: event.violatedDirective,
          blockedURI: event.blockedURI
        });
      });
      localStorage.setItem('nour-os-scene', '3');
      localStorage.setItem('nour-os-locale', 'fr');
      localStorage.setItem('ainour:locale', 'fr');
    });
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === portfolio) {
        const file = resolve(dist, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
        assert.ok(file.startsWith(`${dist}${sep}`));
        return route.fulfill({ path: file, headers: PAGES_HEADERS }).catch(() => route.fulfill({ status: 404 }));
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
      const pathname = url.pathname;
      if (pathname === '/api/owner') return json({ ownerToken: 'mock-mobile-portfolio-owner' });
      if (pathname === '/api/meta') return json({
        flags: { assistant_enabled: true, text_enabled: true, live_enabled: true },
        voiceGateway: false,
        voiceAllowance: { remainingMs: 600_000, resetsAt: Date.now() + 3_600_000 }
      });
      return json({});
    });

    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    page.on('pageerror', (error) => report.pageErrors.push(error.message));
    const cdp = await context.newCDPSession(page);
    await page.goto(`${portfolio}/`);
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en',
      'Stale French local-storage values must not override the English default');
    assert.equal(await page.locator('.intro-language-toggle').count(), 0, 'The intro language pill should be removed');
    assert.equal(await page.locator('#readViewBtn, .mobile-navigation [data-nav="reading"]').count(), 0, 'Read controls should be removed');
    await page.locator('[data-explore="independent"]').click();
    await page.waitForFunction(() => document.body.classList.contains('ready')).catch(async error => {
      const state = await page.evaluate(() => ({
        body: document.body.className,
        status: window.NourOS?.getStatus?.() || null,
        intro: document.querySelector('#introChoices')?.outerHTML.slice(0, 600) || null
      }));
      throw new Error(`Portfolio entry did not finish: ${JSON.stringify({ state, pageErrors: report.pageErrors })}; ${error.message}`);
    });
    report.contactPortraitDeferredUntilRoute = !await page.evaluate(() =>
      performance.getEntriesByType('resource')
        .some(entry => new URL(entry.name).pathname.includes('/portraits/nour-contact-'))
    );
    assert.equal(report.contactPortraitDeferredUntilRoute, true,
      'Contact portrait downloaded before the Contact route was opened');

    const routeTo = async (path) => {
      await page.evaluate((next) => { location.hash = next; }, path);
      await page.waitForFunction((next) => window.NourOS?.getStatus().route === next, path);
      await page.waitForTimeout(240);
    };
    const measure = async (profile, pageName) => page.evaluate(({ profile, pageName }) => {
      const rect = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return {
          x: Math.round(box.x * 10) / 10,
          y: Math.round(box.y * 10) / 10,
          width: Math.round(box.width * 10) / 10,
          height: Math.round(box.height * 10) / 10,
          bottom: Math.round(box.bottom * 10) / 10
        };
      };
      const nav = [...document.querySelectorAll('.mobile-navigation [data-nav]')].map((button) => {
        const box = button.getBoundingClientRect();
        return {
          label: button.getAttribute('aria-label') || button.textContent.trim(),
          text: button.innerText.trim(),
          route: button.dataset.nav,
          current: button.getAttribute('aria-current'),
          visible: Boolean(button.getClientRects().length && getComputedStyle(button).visibility !== 'hidden'),
          rect: {
            x: Math.round(box.x * 10) / 10,
            y: Math.round(box.y * 10) / 10,
            width: Math.round(box.width * 10) / 10,
            height: Math.round(box.height * 10) / 10,
            bottom: Math.round(box.bottom * 10) / 10
          }
        };
      });
      const viewport = {
        width: innerWidth,
        height: innerHeight,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth
      };
      return {
        profile,
        pageName,
        route: window.NourOS?.getStatus().route || location.hash,
        viewport,
        nav,
        mobileNavigation: rect('.mobile-navigation'),
        overlayBar: rect('#project .pw-bar, #aboutView .pw-bar'),
        toolbar: rect('#toolbar'),
        content: {
          mode: document.body.dataset.mode,
          deck: document.body.dataset.deck,
          mainPanels: (() => {
            const stageBox=document.querySelector('#cardStage').getBoundingClientRect();
            return [...document.querySelectorAll('#cardStage .os-card[data-deck="main"]')].map(card => ({
              index:Number(card.dataset.deckIndex),
              type:card.dataset.type,
              classes:card.className,
              inert:card.inert,
              ariaHidden:card.getAttribute('aria-hidden'),
              box: (() => {
              const box=card.getBoundingClientRect();
                return {
                  x:box.x,y:box.y,width:box.width,height:box.height,bottom:box.bottom,
                  visibleWidth:Math.max(0,Math.min(box.right,stageBox.right)-Math.max(box.left,stageBox.left))
                };
              })()
            }));
          })(),
          mainTrack: (() => {
            const stage=document.querySelector('#cardStage');
            const box=stage.getBoundingClientRect();
            const style=getComputedStyle(stage);
            return {
              x:box.x,right:box.right,width:stage.clientWidth,
              scrollWidth:stage.scrollWidth,scrollLeft:stage.scrollLeft,
              overflowX:style.overflowX,scrollSnapType:style.scrollSnapType,
              touchAction:style.touchAction
            };
          })(),
          activeMainIndex: Number(document.querySelector('#cardStage .os-card.pos-0[data-deck="main"]')?.dataset.deckIndex ?? -1),
          projectPanels: (() => {
            const stage=document.querySelector('#cardStage');
            const stageBox=stage.getBoundingClientRect();
            return [...stage.querySelectorAll('.os-card[data-deck="projects"]')].map(card => ({
              index: Number(card.dataset.deckIndex),
              classes: card.className,
              inert: card.inert,
              ariaHidden: card.getAttribute('aria-hidden'),
              box: (() => {
                const box=card.getBoundingClientRect();
                return {
                  x:box.x,y:box.y,width:box.width,height:box.height,bottom:box.bottom,
                  visibleWidth:Math.max(0,Math.min(box.right,stageBox.right)-Math.max(box.left,stageBox.left))
                };
              })()
            })).filter(card => card.ariaHidden === 'false');
          })(),
          projectTrack: (() => {
            const stage=document.querySelector('#cardStage');
            const box=stage.getBoundingClientRect();
            const style=getComputedStyle(stage);
            return {
              x:box.x,right:box.right,width:stage.clientWidth,
              scrollWidth:stage.scrollWidth,scrollLeft:stage.scrollLeft,
              overflowX:style.overflowX,scrollSnapType:style.scrollSnapType,
              touchAction:style.touchAction
            };
          })(),
          activeProjectIndex: Number(document.querySelector('#cardStage .os-card.pos-0[data-deck="projects"]')?.dataset.deckIndex ?? -1),
          title: document.querySelector('#projectHero .card-body h2, #aboutMeContent h1, #proChapter h2')?.textContent.trim() || null,
          mainCard: rect('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"]'),
          mainCardBody: rect('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .card-body'),
          mainProfileDescription: rect('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .card-position'),
          mainCardBodyHeight: getComputedStyle(document.querySelector('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .card-body') || document.body).height,
          homeDeckArrows: [...document.querySelectorAll('.deck-arrow')].map((arrow) => {
            const box=arrow.getBoundingClientRect();
            return {
              id:arrow.id,
              display:getComputedStyle(arrow).display,
              x:box.x,y:box.y,width:box.width,height:box.height,bottom:box.bottom
            };
          }),
          projectDeckArrows: [...document.querySelectorAll('.deck-arrow')].map(arrow => {
            const box=arrow.getBoundingClientRect();
            return {
              id:arrow.id,
              display:getComputedStyle(arrow).display,
              x:box.x,y:box.y,width:box.width,height:box.height,bottom:box.bottom
            };
          }),
          projectCard: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"]'),
          projectCardBody: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] .card-body'),
          projectCardDescription: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] .card-desc'),
          projectCardBottomRow: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] .card-bottom-row'),
          projectCardAction: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] [data-open]'),
          projectCardBodyHeight: getComputedStyle(document.querySelector('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] .card-body') || document.body).height,
          homeActions: [...document.querySelectorAll('#cardStage .os-card[data-deck="main"][data-type="profile"] .profile-action')].map((button) => {
            const box = button.getBoundingClientRect();
            const touchTarget = document.elementFromPoint(box.left + box.width / 2, box.top - 7);
            return {
              label: button.textContent.trim().replace(/\s+/g, ' '),
              x: Math.round(box.x * 10) / 10,
              y: Math.round(box.y * 10) / 10,
              width: Math.round(box.width * 10) / 10,
              height: Math.round(box.height * 10) / 10,
              right: Math.round(box.right * 10) / 10,
              touchTarget: Boolean(touchTarget && (touchTarget === button || button.contains(touchTarget)))
            };
          }),
          journeyCardCount: document.querySelectorAll('#cardStage .os-card[data-deck="main"][data-type="journey"]').length,
          homeBottomPillDisplay: getComputedStyle(document.querySelector('.carousel-foot')).display,
          homeSectionLinks: [...document.querySelectorAll('body[data-deck="main"] .card-dot')].map((button) => ({
            label: button.innerText.trim(),
            height: Math.round(button.getBoundingClientRect().height * 10) / 10
          })),
          projectFlowCta: rect('[data-project-flow]'),
          dock: rect('#ainourPill'),
          legalFootVisible: (() => {
            const element = document.querySelector('.legal-foot');
            const style = element && getComputedStyle(element);
            return Boolean(element && style.display !== 'none' && style.visibility === 'visible' && Number(style.opacity) > 0);
          })(),
          legalFoot: rect('.legal-foot'),
          legalLinks: [...document.querySelectorAll('.legal-foot a')].map(link => {
            const box = link.getBoundingClientRect();
            const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
            return {
              text: link.textContent.trim(),
              x: Math.round(box.x * 10) / 10,
              y: Math.round(box.y * 10) / 10,
              width: Math.round(box.width * 10) / 10,
              height: Math.round(box.height * 10) / 10,
              right: Math.round(box.right * 10) / 10,
              bottom: Math.round(box.bottom * 10) / 10,
              fontSize: getComputedStyle(link).fontSize,
              background: getComputedStyle(link).backgroundColor,
              borderWidth: getComputedStyle(link).borderTopWidth,
              boxShadow: getComputedStyle(link).boxShadow,
              receivesHit: Boolean(hit && (hit === link || link.contains(hit)))
            };
          })
        }
      };
    }, { profile: profile.name, pageName });

    for (const profile of profiles) {
      await page.setViewportSize({ width: profile.width, height: profile.height });
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profile.insets });
      await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
      await page.waitForTimeout(80);
      const profileResult = { name: profile.name, insets: profile.insets, pages: [] };

      for (const [name, route] of [
        ['home', '/home'],
        ['me', '/me'],
        ['brain', '/me/brain'],
        ['journey', '/journey/sales'],
        ['projects', '/projects'],
        ['contact', '/contact']
      ]) {
        await routeTo(route);
        if (name === 'contact') {
          await page.waitForFunction(() => {
            const image = document.querySelector('.contact-portrait img');
            return image?.complete && image.naturalWidth > 0;
          });
          const contactImage = await page.locator('.contact-portrait img').evaluate(image => ({
            src: image.currentSrc,
            width: image.naturalWidth,
            height: image.naturalHeight
          }));
          assert.match(contactImage.src, /nour-contact-(640|1200)\.webp$/);
          assert.ok(contactImage.width > 0 && contactImage.height > 0);
          assert.ok(contactImage.width / contactImage.height > 0.74 &&
            contactImage.width / contactImage.height < 0.8,
          `Unexpected contact portrait aspect ratio: ${JSON.stringify(contactImage)}`);
          report.contactPortrait = contactImage;
        }
        if (name === 'home' && (profile.width <= 760 || profile.name === 'short-landscape-844x390')) {
          const profileCopy = await page.locator('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .card-position').evaluate(element => ({
            text: element.innerText,
            clipped: element.scrollHeight > element.clientHeight + 1,
            lineClamp: getComputedStyle(element).webkitLineClamp
          }));
          assert.equal(profileCopy.text, 'I’m Nour Chkair. Here, you’ll get to know a little about me, the experiences that have shaped me, and the way I see things.',
            `${profile.name}: the Me card should retain the complete introduction`);
          assert.equal(profileCopy.clipped, false, `${profile.name}: the Me card introduction is clipped`);
          assert.equal(profileCopy.lineClamp, 'none', `${profile.name}: the Me card introduction is line-clamped`);
        }
        const geometry = await measure(profile, name);
        profileResult.pages.push(geometry);
        report.pages.push(geometry);
        if (name === 'home' && (profile.width <= 1020 || profile.height <= 500)) {
          const legal = geometry.content;
          assert.equal(legal.legalFootVisible, true, `${profile.name}: mobile legal links are hidden`);
          assert.deepEqual(legal.legalLinks.map(link => link.text), ['Privacy', 'Terms']);
          assert.ok(Math.abs(legal.legalFoot.x + legal.legalFoot.width / 2 - profile.width / 2) <= 1,
            `${profile.name}: legal links are not centered (${JSON.stringify(legal.legalFoot)})`);
          assert.ok(legal.legalFoot.height <= 13 &&
            legal.legalLinks.every(link => Number.parseFloat(link.fontSize) <= 9 && link.height <= 13 &&
              link.background === 'rgba(0, 0, 0, 0)' && link.borderWidth === '0px' &&
              link.boxShadow === 'none' && link.receivesHit),
          `${profile.name}: legal links should be small, plain text (${JSON.stringify(legal.legalLinks)})`);
          assert.ok(legal.legalLinks[0].right <= legal.legalLinks[1].x,
            `${profile.name}: legal links overlap`);
          if (legal.dock?.width > 0) {
            assert.ok(legal.dock.bottom + 4 <= legal.legalFoot.y,
              `${profile.name}: legal text should sit below the chat bar (${JSON.stringify({ legal: legal.legalFoot, dock: legal.dock })})`);
          }
        }
        await page.screenshot({
          path: join(output, `${profile.name}-${name}.jpg`),
          quality: 86,
          animations: 'disabled'
        });
        if (name === 'me') {
          assert.equal(await page.locator('#aboutMeContent details[lang="fr"]').count(), 0,
            'The About view should not use a section-specific French disclosure');
        }
      }

      for (const id of projects) {
        await routeTo(`/projects/${id}`);
        const overview = await page.evaluate(({ profile, id }) => {
          const text = (selector) => document.querySelector(selector)?.innerText.trim() || '';
          const project = document.querySelector('#project');
          const flowCta = document.querySelector('[data-project-flow]');
          const flowFooter = flowCta?.closest('.pw-overview-foot');
          const flowSlot = flowCta?.closest('.pw-overview-cta-slot');
          const challengesPanel = document.querySelector('.pw-overview-challenges');
          const flowRect = flowCta?.getBoundingClientRect();
          const flowHit = flowRect && document.elementFromPoint(flowRect.left + flowRect.width / 2, flowRect.top + flowRect.height / 2);
          const identityTitle = document.querySelector('#projectHero .project-identity-card .card-caption [role="heading"]');
          const identitySubtitle = document.querySelector('#projectHero .project-identity-card .card-caption span');
          return {
            profile,
            id,
            route: window.NourOS?.getStatus().route,
            title: identityTitle?.textContent.trim() || text('#projectHero .card-body h2'),
            subtitle: identitySubtitle?.textContent.trim() || '',
            description: text('#projectHero .card-body .card-desc'),
            overviewDescription: text('.pw-overview-what .pw-overview-lead'),
            floatingTitle: text('#projectOverviewTitle h1'),
            projectHeroDisplay: getComputedStyle(document.querySelector('#projectHeroSlot')).display,
            overviewCarousel: {
              display: getComputedStyle(document.querySelector('#projectStage')).display,
              scrollWidth: document.querySelector('#projectStage')?.scrollWidth || 0,
              clientWidth: document.querySelector('#projectStage')?.clientWidth || 0,
              panels: [...document.querySelectorAll('#projectStage .pw-overview-window')].map(panel => ({
                title: panel.querySelector('h2')?.textContent.trim() || '',
                width: Math.round(panel.getBoundingClientRect().width)
              })),
              paginationDisplay: getComputedStyle(document.querySelector('#projectOverviewPagination')).display,
              pagination: [...document.querySelectorAll('#projectOverviewPagination button')].map(button => ({
                label: button.getAttribute('aria-label'),
                pressed: button.getAttribute('aria-pressed'),
                width: Math.round(button.getBoundingClientRect().width),
                height: Math.round(button.getBoundingClientRect().height)
              }))
            },
            challenges: text('#pwOverviewChallengesTitle') && text('.pw-overview-challenges .pw-overview-list'),
            value: text('#pwOverviewValueTitle') && text('.pw-overview-list--value'),
            contribution: text('#pwContributionTitle') && text('.pw-overview-contribution'),
            flowCtaCount: document.querySelectorAll('[data-project-flow]').length,
            flowCta: (() => {
              if (!flowCta) return null;
              return { x: Math.round(flowRect.x), y: Math.round(flowRect.y), width: Math.round(flowRect.width), height: Math.round(flowRect.height), bottom: Math.round(flowRect.bottom) };
            })(),
            flowCtaPosition: flowSlot ? getComputedStyle(flowSlot).position : null,
            flowCtaHit: Boolean(flowCta && flowHit && (flowHit === flowCta || flowCta.contains(flowHit))),
            flowCtaBeforeChallenges: Boolean(flowCta && challengesPanel &&
              (flowCta.compareDocumentPosition(challengesPanel) & Node.DOCUMENT_POSITION_FOLLOWING)),
            flowFooterParent: flowFooter?.parentElement?.className || null,
            whatTop: Math.round(document.querySelector('.pw-overview-what')?.getBoundingClientRect().top || 0),
            whatBottom: Math.round(document.querySelector('.pw-overview-what')?.getBoundingClientRect().bottom || 0),
            challengeTop: Math.round(document.querySelector('.pw-overview-challenges')?.getBoundingClientRect().top || 0),
            challengeBottom: Math.round(document.querySelector('.pw-overview-challenges')?.getBoundingClientRect().bottom || 0),
            valueTop: Math.round(document.querySelector('.pw-overview-value')?.getBoundingClientRect().top || 0),
            valueBottom: Math.round(document.querySelector('.pw-overview-value')?.getBoundingClientRect().bottom || 0),
            globalNavDisplay: getComputedStyle(document.querySelector('#project .pw-global-nav') || document.body).display,
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: innerWidth,
            pageScrollHeight: project?.scrollHeight || 0,
            dockTop: document.querySelector('#ainourPill')?.getBoundingClientRect().top || 0,
            dockBottom: document.querySelector('#ainourPill')?.getBoundingClientRect().bottom || 0
          };
        }, { profile: profile.name, id });
        if (profile.width <= 760 || profile.name === 'short-landscape-844x390') {
          assert.ok(overview.floatingTitle, `${profile.name}/${id}: floating project title is missing`);
          assert.ok(overview.title, `${profile.name}/${id}: project identity title is missing`);
          assert.equal(overview.projectHeroDisplay, 'none', `${profile.name}/${id}: original project card was not replaced`);
          assert.equal(overview.overviewCarousel.panels.length, 3, `${profile.name}/${id}: expected three swipe panels`);
          assert.ok(overview.overviewCarousel.scrollWidth > overview.overviewCarousel.clientWidth,
            `${profile.name}/${id}: detail panels are not horizontally scrollable`);
          assert.equal(overview.overviewCarousel.paginationDisplay, 'flex');
        }
        report.projects.push(overview);
        if (id === 'acquisition') {
          await page.screenshot({
            path: join(output, `${profile.name}-project-overview.jpg`),
            quality: 86,
            animations: 'disabled'
          });
        }
      }
      report.profiles.push(profileResult);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profiles[0].insets });
    await routeTo('/home');
    const expectedNavigation = ['Home', 'About', 'Quick View', 'Projects', 'Contact'];
    const mobileNavigation = page.locator('.mobile-navigation');
    assert.deepEqual(await mobileNavigation.locator('a span').allInnerTexts(), expectedNavigation);
    assert.equal(await mobileNavigation.locator('[data-site-language-toggle]').count(), 1, 'Language switching should remain available in mobile navigation');
    const visibleHomePanels = await page.locator('#cardStage .os-card[data-deck="main"]').evaluateAll(cards => cards.map(card => {
      const box=card.getBoundingClientRect();
      return {
        type:card.dataset.type,
        classes:card.className,
        ariaHidden:card.getAttribute('aria-hidden'),
        box:{x:box.x,y:box.y,width:box.width,height:box.height,bottom:box.bottom}
      };
    }).filter(card => card.ariaHidden === 'false'));
    assert.equal(visibleHomePanels.length, 2,
      `Home should show its cards on the swipe track: ${JSON.stringify(visibleHomePanels)}`);
    assert.equal(visibleHomePanels[0].type, 'profile');
    assert.equal(visibleHomePanels[1].type, 'projects');
    assert.equal(await page.locator('#cardStage .os-card.pos-0[data-deck="main"]').getAttribute('data-type'), 'profile');
    const homeCarouselLayout = await page.evaluate(() => {
      const stage = document.querySelector('#cardStage');
      const stageBox = stage.getBoundingClientRect();
      const cards = [...stage.querySelectorAll('.os-card[data-deck="main"]')];
      const active = cards.find(card => card.classList.contains('pos-0'));
      const incoming = cards.find(card => card.dataset.type === 'projects');
      const activeBox = active.getBoundingClientRect();
      const incomingBox = incoming.getBoundingClientRect();
      const style = getComputedStyle(stage);
      return {
        scrollWidth: stage.scrollWidth,
        clientWidth: stage.clientWidth,
        scrollLeft: stage.scrollLeft,
        scrollSnapType: style.scrollSnapType,
        touchAction: style.touchAction,
        activeCenter: activeBox.left + activeBox.width / 2,
        stageCenter: stageBox.left + stage.clientWidth / 2,
        incomingPeek: Math.max(0, Math.min(incomingBox.right, stageBox.right) -
          Math.max(incomingBox.left, stageBox.left)),
        incomingWidth: incomingBox.width
      };
    });
    assert.ok(homeCarouselLayout.scrollWidth > homeCarouselLayout.clientWidth &&
      homeCarouselLayout.scrollSnapType.includes('x mandatory') &&
      homeCarouselLayout.touchAction.includes('pan-x'),
    `Home should use a horizontally swipeable snap track: ${JSON.stringify(homeCarouselLayout)}`);
    assert.ok(Math.abs(homeCarouselLayout.activeCenter - homeCarouselLayout.stageCenter) <= 2 &&
      homeCarouselLayout.incomingPeek >= 16 && homeCarouselLayout.incomingPeek < homeCarouselLayout.incomingWidth,
    `Home should center the active card and preview the next one: ${JSON.stringify(homeCarouselLayout)}`);
    const profileDescription=page.locator('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .card-position');
    assert.equal(await profileDescription.innerText(), 'I’m Nour Chkair. Here, you’ll get to know a little about me, the experiences that have shaped me, and the way I see things.');
    const profileDescriptionState=await profileDescription.evaluate(element=>{
      const style=getComputedStyle(element),box=element.getBoundingClientRect();
      const parentElement=element.parentElement,parent=parentElement.getBoundingClientRect(),parentStyle=getComputedStyle(parentElement);
      return {text:element.innerText,display:style.display,visibility:style.visibility,opacity:style.opacity,
        height:box.height,scrollHeight:element.scrollHeight,clientHeight:element.clientHeight,lineClamp:style.webkitLineClamp,
        y:box.y,bottom:box.bottom,parentHeight:parent.height,parentBottom:parent.bottom,
        parentOverflow:parentStyle.overflow,parentDisplay:parentStyle.display,parentHeightStyle:parentStyle.height,
        parentMaxHeight:parentStyle.maxHeight,parentFlexDirection:parentStyle.flexDirection,parentPadding:parentStyle.padding,
        children:[...parentElement.children].map(child=>({className:child.className,height:child.getBoundingClientRect().height,
          y:child.getBoundingClientRect().y,bottom:child.getBoundingClientRect().bottom,margin:getComputedStyle(child).margin}))};
    });
    assert.ok(profileDescriptionState.height>0&&profileDescriptionState.display!=='none',
      `The Me card introduction should remain visible beneath its greeting: ${JSON.stringify(profileDescriptionState)}`);
    assert.ok(profileDescriptionState.scrollHeight<=profileDescriptionState.clientHeight+1&&profileDescriptionState.lineClamp==='none',
      `The full Me description should be readable without clipping: ${JSON.stringify(profileDescriptionState)}`);
    const homeActions = await page.locator('#cardStage .os-card[data-deck="main"][data-type="profile"] .profile-action').evaluateAll(buttons =>
      buttons.map(button => ({
        label: button.textContent.trim().replace(/\s+/g, ' '),
        box: button.getBoundingClientRect().toJSON(),
        touchTarget: (() => {
          const box=button.getBoundingClientRect();
          const hit=document.elementFromPoint(box.left+box.width/2,box.top-7);
          return Boolean(hit&&(hit===button||button.contains(hit)));
        })()
      }))
    );
    assert.deepEqual(homeActions.map(({ label }) => label), ['Explore About ↗', 'Explore My Journey ↗']);
    assert.ok(homeActions.every(({ box, touchTarget }) => box.width >= 44 && box.height <= 28 && touchTarget),
      `Compact Home actions should retain a 44px pseudo hit region: ${JSON.stringify(homeActions)}`);
    assert.ok(homeActions[1].box.x >= homeActions[0].box.right,
      'Explore About and Explore My Journey should sit beside each other without overlap');
    assert.ok(homeActions[0].box.y>=profileDescriptionState.bottom+6&&
      homeActions.every(({box})=>box.bottom<=profileDescriptionState.parentBottom-4)&&
      profileDescriptionState.parentBottom-homeActions[1].box.bottom<=16,
    `Both Home actions should follow the copy and sit at the panel bottom: ${JSON.stringify({profileDescriptionState,homeActions})}`);
    assert.equal(await page.locator('#cardStage .os-card[data-deck="main"][data-type="journey"]').count(), 0,
      'My Journey should be opened from the Me card, not shown as its own Home card');
    assert.equal(await page.locator('#cardStage .os-card[data-deck="main"][aria-hidden="false"]').count(), 2,
      'Home should expose both cards on its horizontal track');
    assert.equal(await mobileNavigation.locator('a[data-nav="home"]').getAttribute('aria-current'), 'page',
      'Home card paging should keep Home selected instead of highlighting About or Projects');
    const navigationTargets = await mobileNavigation.locator('a').evaluateAll((links) => links.map((link) => {
      const box = link.getBoundingClientRect();
      return { width: box.width, height: box.height, href: link.getAttribute('href') };
    }));
    assert.ok(navigationTargets.every((target) => target.width >= 44 && target.height >= 44));
    const homeBottomPillDisplay = await page.locator('.carousel-foot').evaluate(element => getComputedStyle(element).display);
    assert.equal(homeBottomPillDisplay, 'flex', 'Home should show pagination for the swipeable cards');
    const homePagination=await page.locator('#cardDots .card-dot').evaluateAll(buttons=>buttons.map(button=>{
      const box=button.getBoundingClientRect();
      return {
        label:button.getAttribute('aria-label'),
        current:button.getAttribute('aria-current'),
        width:box.width,height:box.height,
        display:getComputedStyle(button).display
      };
    }));
    assert.equal(homePagination.length,2);
    assert.ok(homePagination.every(button=>button.width>=40&&button.height>=44&&button.display!=='none'));
    assert.equal(homePagination[0].current,'true');
    const homeArrows=await page.locator('.deck-arrow').evaluateAll(arrows=>arrows.map(arrow=>{
      const box=arrow.getBoundingClientRect();
      return {display:getComputedStyle(arrow).display,height:box.height,centerY:box.top+box.height/2};
    }));
    assert.ok(homeArrows.length===2&&homeArrows.every(arrow=>arrow.display==='none'),
      `Home should use swipe and pagination instead of arrows: ${JSON.stringify(homeArrows)}`);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const homeStageBox=await page.locator('#cardStage').boundingBox();
    const homeTouchX=homeStageBox.x+homeStageBox.width/2;
    const homeTouchY=homeStageBox.y+80;
    await cdp.send('Input.dispatchTouchEvent',{
      type:'touchStart',
      touchPoints:[{id:1,x:homeTouchX,y:homeTouchY,radiusX:2,radiusY:2,force:1}]
    });
    for(const x of [homeTouchX-70,homeTouchX-145,homeTouchX-220]){
      await cdp.send('Input.dispatchTouchEvent',{
        type:'touchMove',
        touchPoints:[{id:1,x,y:homeTouchY,radiusX:2,radiusY:2,force:1}]
      });
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(() =>
      document.querySelector('#cardStage .os-card.pos-0[data-deck="main"]')?.dataset.type === 'projects'
    );
    assert.ok(await page.locator('#cardStage').evaluate(stage=>stage.scrollLeft>0),
      'A horizontal touch swipe should move the Home track');
    assert.equal(await page.locator('#cardDots [data-dot-index="1"]').getAttribute('aria-current'),'true',
      'Home pagination should follow the card selected by swiping');
    assert.equal(await page.locator('#cardStage .os-card[data-deck="main"][aria-hidden="false"]').count(),2);
    const mainProjectsDescription=page.locator('#cardStage .os-card.pos-0[data-deck="main"][data-type="projects"] .card-desc');
    assert.ok((await mainProjectsDescription.innerText()).length>0&&
      (await mainProjectsDescription.boundingBox())?.height>0,
    'The Home Projects card description should remain visible');
    const selectedWorkGeometry=await page.locator('#cardStage .os-card.pos-0[data-deck="main"][data-type="projects"]').evaluate(card=>{
      const body=card.querySelector('.card-body').getBoundingClientRect();
      const description=card.querySelector('.card-desc').getBoundingClientRect();
      const action=card.querySelector('[data-open-deck]').getBoundingClientRect();
      return {body:{left:body.left,bottom:body.bottom,height:body.height},
        description:{bottom:description.bottom,height:description.height,text:card.querySelector('.card-desc').innerText},
        action:{left:action.left,top:action.top,bottom:action.bottom}};
    });
    assert.ok(selectedWorkGeometry.description.height>0&&selectedWorkGeometry.description.text.length>=110&&
      selectedWorkGeometry.action.left<=selectedWorkGeometry.body.left+20&&
      selectedWorkGeometry.action.bottom<=selectedWorkGeometry.body.bottom-4&&
      selectedWorkGeometry.action.top-selectedWorkGeometry.description.bottom>=4&&
      selectedWorkGeometry.action.top-selectedWorkGeometry.description.bottom<=24,
    `Selected Work should show its full-length summary above a compact bottom-left CTA: ${JSON.stringify(selectedWorkGeometry)}`);
    await page.locator('#cardDots [data-dot-index="0"]').click();
    await page.waitForFunction(() =>
      document.querySelector('#cardStage .os-card.pos-0[data-deck="main"]')?.dataset.type === 'profile' &&
      document.querySelector('#cardDots [data-dot-index="0"]')?.getAttribute('aria-current') === 'true'
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#cardDots [data-dot-index="1"]').click();
    await page.waitForFunction(() =>
      document.querySelector('#cardStage .os-card.pos-0[data-deck="main"]')?.dataset.type === 'projects'
    );
    assert.equal(await page.locator('#cardStage .card-slide-in, #cardStage .card-slide-out').count(),0,
      'Card paging should not run transition animations when reduced motion is requested');
    await page.waitForFunction(() => {
      const stage=document.querySelector('#cardStage');
      const card=stage?.querySelector('.os-card.pos-0[data-deck="main"]');
      if(!stage||!card) return false;
      const stageBox=stage.getBoundingClientRect(),cardBox=card.getBoundingClientRect();
      return Math.abs(cardBox.left+cardBox.width/2-(stageBox.left+stage.clientWidth/2))<=2;
    });
    const selectedWorkButton = page.locator('#cardStage .os-card.pos-0[data-deck="main"] [data-open-deck]');
    await selectedWorkButton.waitFor({ state: 'visible' });
    const selectedWorkHit=await selectedWorkButton.evaluate(button=>{
      const box=button.getBoundingClientRect();
      const hit=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2);
      return {
        box:{x:box.x,y:box.y,width:box.width,height:box.height},
        hit:hit?.outerHTML.slice(0,180)||null,
        buttonStyle:getComputedStyle(button).pointerEvents,
        cardStyle:getComputedStyle(button.closest('.os-card')).pointerEvents,
        stageStyle:getComputedStyle(document.querySelector('#cardStage')).pointerEvents
      };
    });
    assert.ok(selectedWorkHit.hit?.includes('data-open-deck'),
      `The centered Selected Work action should receive pointer input: ${JSON.stringify(selectedWorkHit)}`);
    await page.mouse.click(
      selectedWorkHit.box.x+selectedWorkHit.box.width/2,
      selectedWorkHit.box.y+selectedWorkHit.box.height/2
    );
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects');
    assert.equal(await mobileNavigation.locator('a[data-nav="projects"]').getAttribute('aria-current'), 'page');
    const visibleProjectIndexes = async () => page.locator('#cardStage .os-card[data-deck="projects"][aria-hidden="false"]')
      .evaluateAll(cards => cards.map(card => Number(card.dataset.deckIndex)));
    const activeProjectIndex = async () => Number(await page.locator('#cardStage .os-card.pos-0[data-deck="projects"]')
      .getAttribute('data-deck-index'));
    assert.deepEqual(await visibleProjectIndexes(), [0, 1, 2, 3, 4],
      'The mobile Projects deck should expose its cards on a horizontal track');
    assert.equal(await activeProjectIndex(), 0);
    await page.waitForFunction(() => {
      const stage = document.querySelector('#cardStage');
      const card = stage?.querySelector('.os-card.pos-0[data-deck="projects"]');
      if (!stage || !card) return false;
      const stageBox = stage.getBoundingClientRect();
      const cardBox = card.getBoundingClientRect();
      return Math.abs(cardBox.left + cardBox.width / 2 -
        (stageBox.left + stage.clientWidth / 2)) <= 2;
    });
    const projectCarouselLayout = await page.evaluate(() => {
      const stage = document.querySelector('#cardStage');
      const stageBox = stage.getBoundingClientRect();
      const cards = [...stage.querySelectorAll('.os-card[data-deck="projects"]')];
      const active = cards.find(card => card.classList.contains('pos-0'));
      const incoming = cards.find(card => Number(card.dataset.deckIndex) === 1);
      const activeBox = active.getBoundingClientRect();
      const incomingBox = incoming.getBoundingClientRect();
      const style = getComputedStyle(stage);
      return {
        scrollWidth: stage.scrollWidth,
        clientWidth: stage.clientWidth,
        scrollLeft: stage.scrollLeft,
        scrollSnapType: style.scrollSnapType,
        touchAction: style.touchAction,
        activeIndex: Number(active.dataset.deckIndex),
        activeCenter: activeBox.left + activeBox.width / 2,
        stageCenter: stageBox.left + stage.clientWidth / 2,
        incomingPeek: Math.max(0, Math.min(incomingBox.right, stageBox.right) -
          Math.max(incomingBox.left, stageBox.left)),
        incomingWidth: incomingBox.width
      };
    });
    assert.ok(projectCarouselLayout.scrollWidth > projectCarouselLayout.clientWidth &&
      projectCarouselLayout.scrollSnapType.includes('x mandatory') &&
      projectCarouselLayout.touchAction.includes('pan-x'),
    `Projects should use a horizontally swipeable snap track: ${JSON.stringify(projectCarouselLayout)}`);
    assert.equal(projectCarouselLayout.activeIndex, 0);
    assert.ok(Math.abs(projectCarouselLayout.activeCenter - projectCarouselLayout.stageCenter) <= 2,
      `The active project card should be centered: ${JSON.stringify(projectCarouselLayout)}`);
    assert.ok(projectCarouselLayout.incomingPeek >= 16 &&
      projectCarouselLayout.incomingPeek < projectCarouselLayout.incomingWidth,
    `The next project card should visibly peek beside the active card: ${JSON.stringify(projectCarouselLayout)}`);
    await page.setViewportSize({ width: 844, height: 390 });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profiles[2].insets });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(100);
    await page.waitForFunction(() => {
      const stage=document.querySelector('#cardStage');
      const card=stage?.querySelector('.os-card.pos-0[data-deck="projects"]');
      if(!stage||!card) return false;
      const stageBox=stage.getBoundingClientRect(),cardBox=card.getBoundingClientRect();
      return Math.abs(cardBox.left+cardBox.width/2-(stageBox.left+stage.clientWidth/2))<=2;
    });
    const landscapeProjectCard=await page.locator('#cardStage .os-card.pos-0[data-deck="projects"]')
      .evaluate(card=>{
        const box=card.getBoundingClientRect();
        return {index:Number(card.dataset.deckIndex),x:box.x,y:box.y,width:box.width,right:box.right};
      });
    const landscapeProjectArrows=await page.locator('.deck-arrow').evaluateAll(arrows=>arrows.map(arrow=>{
      const box=arrow.getBoundingClientRect();
      return {display:getComputedStyle(arrow).display,x:box.x,right:box.right,y:box.y,height:box.height};
    }));
    assert.equal(landscapeProjectCard.index, 0);
    assert.ok(landscapeProjectCard.x>=profiles[2].insets.left&&landscapeProjectCard.right<=844-profiles[2].insets.right,
      `Landscape project card should fit within the safe area: ${JSON.stringify(landscapeProjectCard)}`);
    assert.ok(landscapeProjectArrows.length===2&&landscapeProjectArrows.every(arrow=>arrow.display==='none'),
      `Compact landscape Projects should use swipe rather than side arrows: ${JSON.stringify(landscapeProjectArrows)}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profiles[0].insets });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(180);
    assert.deepEqual(await visibleProjectIndexes(), [0, 1, 2, 3, 4]);
    const restoredProjectState=await page.evaluate(()=>{
      const stage=document.querySelector('#cardStage'),active=stage.querySelector('.os-card.pos-0[data-deck="projects"]');
      const stageBox=stage.getBoundingClientRect(),box=active.getBoundingClientRect();
      return {
        active:Number(active.dataset.deckIndex),scrollLeft:stage.scrollLeft,
        stageCenter:stageBox.left+stage.clientWidth/2,cardCenter:box.left+box.width/2,
        scrollWidth:stage.scrollWidth,width:stage.clientWidth
      };
    });
    assert.equal(restoredProjectState.active, 0,
      `Changing orientation should keep the first project centered: ${JSON.stringify(restoredProjectState)}`);
    const projectStageBox = await page.locator('#cardStage').boundingBox();
    const touchX = projectStageBox.x + projectStageBox.width / 2;
    const touchY = projectStageBox.y + 80;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ id: 1, x: touchX, y: touchY, radiusX: 2, radiusY: 2, force: 1 }]
    });
    for (const x of [touchX - 70, touchX - 145, touchX - 220]) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ id: 1, x, y: touchY, radiusX: 2, radiusY: 2, force: 1 }]
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() =>
      Number(document.querySelector('#cardStage .os-card.pos-0[data-deck="projects"]')?.dataset.deckIndex) === 1
    );
    assert.ok(await page.locator('#cardStage').evaluate(stage => stage.scrollLeft > 0),
      'A horizontal touch swipe should move the Projects track');
    assert.equal(await page.locator('#cardDots [data-dot-index="1"]').getAttribute('aria-current'), 'true',
      'The project pagination should follow the card selected by swiping');
    await page.locator('#cardDots [data-dot-index="2"]').click();
    await page.waitForFunction(() =>
      Number(document.querySelector('#cardStage .os-card.pos-0[data-deck="projects"]')?.dataset.deckIndex) === 2
    );
    await page.locator('#cardDots [data-dot-index="1"]').click();
    await page.waitForFunction(() =>
      Number(document.querySelector('#cardStage .os-card.pos-0[data-deck="projects"]')?.dataset.deckIndex) === 1
    );
    // The active index updates before the CSS smooth-scroll/snap finishes.
    await page.waitForFunction(() => {
      const stage=document.querySelector('#cardStage');
      const card=stage?.querySelector('.os-card.pos-0[data-deck="projects"]');
      if(!stage||!card) return false;
      const stageBox=stage.getBoundingClientRect(),cardBox=card.getBoundingClientRect();
      return Math.abs((stageBox.left+stageBox.width/2)-(cardBox.left+cardBox.width/2))<=1;
    });
    const projectButtonPoint=await page.locator('#cardStage .os-card.pos-0[data-deck="projects"] [data-open]').evaluate(button=>{
      const box=button.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
      return {x,y,receivesHit:document.elementFromPoint(x,y)===button};
    });
    assert.equal(projectButtonPoint.receivesHit,true,'The selected project action should be the pointer target');
    await page.mouse.click(projectButtonPoint.x,projectButtonPoint.y);
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/h2ops');
    await page.locator('#projectBack').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects');
    await mobileNavigation.locator('a[data-nav="home"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await mobileNavigation.locator('a[data-nav="contact"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/contact');
    await mobileNavigation.locator('a[data-nav="home"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await page.goBack();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/contact');
    const backRoute = await page.evaluate(() => window.NourOS?.getStatus().route);
    await routeTo('/home');
    await page.locator('#cardStage .os-card.pos-0[data-type="profile"] [data-open-about]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/me');
    await page.locator('#aboutBack').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await page.locator('#cardStage .os-card.pos-0[data-type="profile"] [data-open-journey]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route.startsWith('/journey'));
    await page.locator('#aboutBack').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await routeTo('/home');
    report.navigation = {
      labels: await mobileNavigation.locator('a span').allInnerTexts(),
      targets: navigationTargets,
      backRoute
    };

    await routeTo('/projects/acquisition');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('#projectStage').evaluate(stage => stage.scrollTo({ left: 0, behavior: 'instant' }));
    const overviewCarousel = await page.evaluate(() => {
      const stage = document.querySelector('#projectStage');
      const stageBox = stage.getBoundingClientRect();
      const panels = [...document.querySelectorAll('#projectStage .pw-overview-window')];
      const title = document.querySelector('#projectOverviewTitle');
      return {
        title: title?.querySelector('h1')?.textContent.trim() || '',
        titleLabel: title?.querySelector('span')?.textContent.trim() || '',
        titleVisible: Boolean(title && getComputedStyle(title).display !== 'none'),
        heroVisible: getComputedStyle(document.querySelector('#projectHeroSlot')).display !== 'none',
        panels: panels.map(panel => ({
          title: panel.querySelector('h2')?.textContent.trim() || '',
          width: panel.getBoundingClientRect().width,
          peek: Math.max(0, Math.min(panel.getBoundingClientRect().right, stageBox.right) -
            Math.max(panel.getBoundingClientRect().left, stageBox.left))
        })),
        stage: {
          scrollWidth: stage.scrollWidth,
          clientWidth: stage.clientWidth,
          scrollLeft: stage.scrollLeft,
          scrollBehavior: getComputedStyle(stage).scrollBehavior
        },
        activePanel: [...document.querySelectorAll('#projectOverviewPagination button')]
          .find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.overviewPanel || null,
        pagination: [...document.querySelectorAll('#projectOverviewPagination button')].map(button => ({
          label: button.getAttribute('aria-label'),
          pressed: button.getAttribute('aria-pressed'),
          width: button.getBoundingClientRect().width,
          height: button.getBoundingClientRect().height
        }))
      };
    });
    assert.equal(overviewCarousel.title, 'Customer Acquisition');
    assert.equal(overviewCarousel.titleLabel, '', 'The overview heading should not include the Selected project label');
    assert.equal(overviewCarousel.titleVisible, true);
    assert.equal(overviewCarousel.heroVisible, false, 'The original project cover should be replaced on phone detail pages');
    assert.equal(overviewCarousel.panels.length, 3, 'Expected the three project detail panels');
    assert.ok(overviewCarousel.panels.every(panel => panel.width > 180));
    assert.ok(overviewCarousel.stage.scrollWidth > overviewCarousel.stage.clientWidth,
      'The project detail panels should form a horizontally swipeable carousel');
    assert.ok(overviewCarousel.panels[1].peek >= 16,
      `The incoming project panel should visibly peek beside the active panel: ${JSON.stringify(overviewCarousel.panels)}`);
    assert.equal(overviewCarousel.stage.scrollBehavior, 'smooth');
    assert.ok(overviewCarousel.pagination.length === 3 &&
      overviewCarousel.pagination.every(button => button.width >= 44 && button.height >= 40));
    assert.equal(overviewCarousel.activePanel, 'what',
      `A newly opened project carousel should start at the first panel: ${JSON.stringify(overviewCarousel)}`);
    const panelOrder = ['what', 'challenges', 'value'];
    const currentPanelIndex = Math.max(0, panelOrder.indexOf(overviewCarousel.activePanel));
    const incomingPanel = panelOrder[currentPanelIndex === panelOrder.length - 1 ? currentPanelIndex - 1 : currentPanelIndex + 1];
    const outgoingPanel = panelOrder[currentPanelIndex];
    assert.ok(overviewCarousel.panels[panelOrder.indexOf(incomingPanel)].peek >= 16 &&
      overviewCarousel.panels[panelOrder.indexOf(incomingPanel)].peek < overviewCarousel.panels[panelOrder.indexOf(incomingPanel)].width,
    `The incoming project panel should visibly peek beside the active panel: ${JSON.stringify(overviewCarousel)}`);
    await page.locator(`#projectOverviewPagination [data-overview-panel="${incomingPanel}"]`).tap();
    await page.waitForFunction(start => {
      const stage = document.querySelector('#projectStage');
      return stage && Math.abs(stage.scrollLeft - start) > 1;
    }, overviewCarousel.stage.scrollLeft).catch(async error => {
      const state = await page.evaluate(() => {
        const stage = document.querySelector('#projectStage');
        return {
          scrollLeft: stage?.scrollLeft,
          scrollWidth: stage?.scrollWidth,
          clientWidth: stage?.clientWidth,
          buttons: [...document.querySelectorAll('#projectOverviewPagination button')].map(button => ({
            panel: button.dataset.overviewPanel,
            pressed: button.getAttribute('aria-pressed')
          })),
          panels: [...stage.querySelectorAll('.pw-overview-window')].map(panel => {
            const box = panel.getBoundingClientRect();
            return { title: panel.querySelector('h2')?.textContent.trim(), left: box.left, right: box.right };
          })
        };
      });
      throw new Error(`Carousel navigation did not start: ${JSON.stringify(state)}; ${error.message}`);
    });
    const carouselTransition = await page.evaluate(() => {
      const stage = document.querySelector('#projectStage');
      const stageBox = stage.getBoundingClientRect();
      const visibleWidths = [...stage.querySelectorAll('.pw-overview-window')].map(panel => {
        const box = panel.getBoundingClientRect();
        return Math.max(0, Math.min(box.right, stageBox.right) - Math.max(box.left, stageBox.left));
      });
      return { scrollLeft: stage.scrollLeft, maxScroll: stage.scrollWidth - stage.clientWidth, visibleWidths };
    });
    assert.ok(carouselTransition.scrollLeft >= 0 && carouselTransition.scrollLeft <= carouselTransition.maxScroll,
      `The panel navigation should travel through the carousel instead of swapping content: ${JSON.stringify(carouselTransition)}`);
    assert.ok(carouselTransition.visibleWidths[panelOrder.indexOf(outgoingPanel)] > 0 &&
      carouselTransition.visibleWidths[panelOrder.indexOf(incomingPanel)] > 0,
      `Both outgoing and incoming panels should remain visible during the transition: ${JSON.stringify(carouselTransition)}`);
    await page.waitForFunction(panel =>
      document.querySelector(`#projectOverviewPagination [data-overview-panel="${panel}"]`)?.getAttribute('aria-pressed') === 'true',
    incomingPanel);
    if (incomingPanel !== 'value') {
      await page.locator('#projectOverviewPagination [data-overview-panel="value"]').tap();
      await page.waitForFunction(() =>
        document.querySelector('#projectOverviewPagination [data-overview-panel="value"]')?.getAttribute('aria-pressed') === 'true'
      );
    }
    assert.equal(await page.locator('#projectOverviewPagination [data-overview-panel="value"]').getAttribute('aria-pressed'),
      'true', 'Selecting a project detail panel should advance the carousel');
    await page.locator('[data-project-flow]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/acquisition/flow');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/acquisition');

    await page.setViewportSize({ width: 390, height: 844 });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profiles[0].insets });
    await routeTo('/projects');
    await page.locator('.mobile-navigation-language').click();
    await page.waitForFunction(() =>
      document.documentElement.lang === 'fr' &&
      window.NourOS?.getStatus().route === '/projects' &&
      document.querySelector('#cardStage')?.textContent.includes('Projets choisis.')
    );
    assert.equal(await page.evaluate(() => localStorage.getItem('nour-os-locale')), 'fr');
    assert.equal(await page.evaluate(() => localStorage.getItem('ainour:locale')), 'fr',
      'Nupa should follow the persisted site language');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('nour-os-session-locale')), 'fr',
      'An explicit French selection should survive the language-switch reload in this session');
    await routeTo('/projects/acquisition/flow');
    assert.equal(await page.locator('[data-flow-view-toggle="steps"]').innerText(), 'Étapes');
    assert.ok(await page.locator('#projectFlow').innerText().then(text => text.includes('Fonctionnement de l’acquisition')));

    await routeTo('/professional-overview');
    await page.waitForFunction(() => document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'false');
    assert.match(await page.locator('#visitorBriefTitle').innerText(), /Nour Chkair/);
    const quickViewGeometry = await page.evaluate(() => {
      const content = document.querySelector('#visitorBriefContent');
      return {
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: innerWidth,
        contentWidth: content?.clientWidth || 0,
        contentScrollWidth: content?.scrollWidth || 0
      };
    });
    assert.ok(quickViewGeometry.documentWidth <= quickViewGeometry.viewportWidth,
      `Mobile Quick View overflowed the page: ${JSON.stringify(quickViewGeometry)}`);
    await page.locator('#visitorBriefContent a[href="#/case-study/nour-os-nupa"]').tap();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/case-study/nour-os-nupa' &&
      document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'false');
    assert.match(await page.locator('#visitorBriefTitle').innerText(), /Nour OS et Nupa/);
    await page.locator('#visitorBriefClose').tap();
    await page.waitForFunction(() => document.querySelector('#visitorBrief')?.getAttribute('aria-hidden') === 'true');
    await routeTo('/projects/acquisition/flow');

    report.pageErrors = [...new Set(report.pageErrors)];
    report.cspViolations = await page.evaluate(() => window.__nourCspViolations || []);
    report.unexpectedRequests = [...new Set(report.unexpectedRequests)];
    await writeFile(join(output, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
    assert.deepEqual(report.pageErrors, []);
    assert.deepEqual(report.cspViolations, [], 'Browser smoke triggered a Content Security Policy violation');
    assert.deepEqual(report.unexpectedRequests, []);
    assert.ok(report.pages.every((geometry) => geometry.nav.length === 5 && geometry.nav.every((item) => item.visible)));
    assert.ok(report.pages.every((geometry) => geometry.nav.every((item) => item.rect.width >= 44 && item.rect.height >= 44)));
    assert.ok(report.pages.filter((geometry) => geometry.pageName === 'home').every((geometry) => {
      const { profile, content, viewport } = geometry;
      const { mainCard, mainCardBody, mainProfileDescription, homeActions } = content;
      const compact=viewport.width<=760||profile==='short-landscape-844x390';
      const maxBodyRatio=compact?0.62:0.49;
      return mainCard && mainCardBody && mainProfileDescription?.height>0 &&
        mainCardBody.height <= (compact?mainCard.height*maxBodyRatio:Math.max(250,mainCard.height*.49)) + 1 &&
        homeActions.length === 2 &&
        homeActions.every((action) => action.y >= mainCardBody.y && action.y + action.height <= mainCardBody.bottom) &&
        (!compact||content.homeDeckArrows.length===2&&content.homeDeckArrows.every(arrow=>
          arrow.display==='none'
        ));
    }), 'The Home Me card should keep its full-copy panel and both actions within the card');
    assert.ok(report.pages.filter((geometry) => geometry.pageName === 'home').every((geometry) => {
      const { profile, content, viewport } = geometry;
      const compact=viewport.width<=760||profile==='short-landscape-844x390';
      if(!compact) return true;
      const panels=content.mainPanels.filter(panel=>panel.ariaHidden==='false');
      const active=panels.find(panel=>panel.index===content.activeMainIndex);
      const adjacent=panels.find(panel=>panel.index!==content.activeMainIndex);
      const track=content.mainTrack;
      return panels.length===2&&active?.type==='profile'&&adjacent?.type==='projects'&&
        content.homeBottomPillDisplay==='flex'&&content.homeSectionLinks.length===2&&
        content.homeSectionLinks.every(link=>link.height>=43.5)&&
        track.overflowX==='auto'&&track.scrollWidth>track.width&&
        track.scrollSnapType.includes('x mandatory')&&track.touchAction.includes('pan-x')&&
        Math.abs(active.box.x+active.box.width/2-(track.x+track.width/2))<=2&&
        active.box.visibleWidth>=active.box.width-1&&
        adjacent.box.visibleWidth>=16&&adjacent.box.visibleWidth<adjacent.box.width&&
        active.box.bottom<=content.dock.y;
    }), 'Compact Home layouts should show a centered swipe card, visible neighbor, and pagination without colliding with Nupa');
    assert.ok(report.pages.filter((geometry) => geometry.pageName === 'projects').every((geometry) => {
      const { profile, content, viewport } = geometry;
      const { projectCard, projectCardBody, projectCardDescription, projectCardAction } = content;
      const compact=viewport.width<=760||profile==='short-landscape-844x390';
      const maxBodyRatio=profile==='short-landscape-844x390'?0.56:0.31;
      return projectCard && projectCard.height <= 430 && projectCardBody &&
        (!compact||projectCardBody.height<=projectCard.height*maxBodyRatio+1) &&
        projectCardDescription?.height > 0 && projectCardAction &&
        projectCardDescription.bottom <= projectCardAction.y &&
        projectCardDescription.y >= projectCardBody.y &&
        projectCardDescription.bottom <= projectCardBody.bottom &&
        projectCardAction.bottom <= projectCardBody.bottom &&
        (!compact||projectCard.bottom-projectCardAction.bottom<=12) &&
        projectCardAction.bottom <= projectCard.bottom;
    }), 'Mobile project cards should be compact, with visible descriptions above a bottom-left action pill');
    assert.ok(report.pages.every((geometry) => {
      const dock = geometry.content.dock;
      return !dock || geometry.mobileNavigation.bottom < dock.y;
    }));
    assert.ok(report.pages.every((geometry) => geometry.viewport.documentWidth <= geometry.viewport.width));
    assert.ok(report.projects.every((overview) => overview.flowCtaCount === 1 && overview.title && overview.subtitle && !overview.description && overview.overviewDescription));
    assert.ok(report.projects.filter((overview) => overview.viewportWidth <= 1020).every((overview) => overview.flowFooterParent?.includes('pw-overview-cta-slot')));
    assert.ok(report.projects.filter((overview) => overview.viewportWidth <= 1020).every((overview) =>
      overview.flowCtaBeforeChallenges && overview.flowCta.bottom <= overview.dockTop && overview.flowCtaHit));
    assert.ok(report.projects.filter((overview) => overview.profile === 'short-landscape-844x390').every((overview) =>
      overview.flowCtaPosition === 'fixed'));
    assert.ok(report.projects.filter((overview) => overview.profile === 'tablet-landscape-1180x820').every((overview) =>
      overview.flowFooterParent?.includes('pw-overview-cta-slot') &&
      overview.flowCtaPosition === 'fixed' &&
      overview.flowCta.y >= Math.max(overview.challengeBottom, overview.valueBottom) &&
      overview.flowCta.bottom <= overview.dockTop &&
      overview.flowCtaHit));
    assert.ok(report.projects.filter((overview) => overview.viewportWidth <= 1020).every((overview) => overview.globalNavDisplay === 'none'));
    assert.ok(report.pages.filter((geometry) => geometry.pageName === 'home').every((geometry) =>
      geometry.content.journeyCardCount === 0 &&
      geometry.content.homeActions.length === 2 &&
      geometry.content.homeActions[1].x >= geometry.content.homeActions[0].right
    ), 'Home Me-card actions should remain adjacent across responsive profiles');
    assert.ok(report.pages.filter((geometry) => geometry.pageName === 'projects').every((geometry) => {
      const { profile, content, viewport } = geometry;
      const compact=viewport.width<=760||profile==='short-landscape-844x390';
      if(!compact) return true;
      if(content.projectDeckArrows.length!==2||!content.projectDeckArrows.every(arrow=>arrow.display==='none'))
        return false;
      const panels=content.projectPanels;
      const track=content.projectTrack;
      const active=panels.find(panel=>panel.index===content.activeProjectIndex);
      const adjacentIndex=content.activeProjectIndex===projects.length-1
        ?content.activeProjectIndex-1:content.activeProjectIndex+1;
      const adjacent=panels.find(panel=>panel.index===adjacentIndex);
      return panels.length===projects.length&&active&&adjacent&&
        track.overflowX==='auto'&&track.scrollWidth>track.width&&
        track.scrollSnapType.includes('x mandatory')&&track.touchAction.includes('pan-x')&&
        Math.abs(active.box.x+active.box.width/2-(track.x+track.width/2))<=2&&
        active.box.visibleWidth>=active.box.width-1&&
        adjacent.box.visibleWidth>=16&&adjacent.box.visibleWidth<adjacent.box.width&&
        active.box.bottom<=content.dock.y;
    }), 'Compact Projects layouts should show a centered swipe card with a visible neighbor and pagination');
    assert.equal(report.navigation.backRoute, '/contact');
    console.log(`Mobile portfolio mock run completed across ${profiles.length} viewport profiles; report: ${join(output, 'measurements.json')}`);
  } finally {
    await browser.close();
  }
}

await main();
