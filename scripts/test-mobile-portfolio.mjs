// Local responsive portfolio regression. All API requests are mocked.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');

const output = resolve(process.env.MOBILE_PORTFOLIO_RESULTS || 'results/mobile-portfolio');
const dist = resolve('dist');
const portfolio = 'https://portfolio.test';
const apiOrigin = 'https://api.nourchkair.com';
const report = { profiles: [], pages: [], projects: [], pageErrors: [], unexpectedRequests: [] };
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
    await context.addInitScript(() => localStorage.setItem('nour-os-scene', '3'));
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin === portfolio) {
        const file = resolve(dist, `.${url.pathname === '/' ? '/index.html' : url.pathname}`);
        assert.ok(file.startsWith(`${dist}${sep}`));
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
          mainPanels: [...document.querySelectorAll('#cardStage .os-card[data-deck="main"]')].map(card => ({
            type: card.dataset.type,
            classes: card.className,
            inert: card.inert,
            ariaHidden: card.getAttribute('aria-hidden'),
            box: (() => {
              const box=card.getBoundingClientRect();
              return {x:box.x,y:box.y,width:box.width,height:box.height,bottom:box.bottom};
            })()
          })),
          projectPanels: [...document.querySelectorAll('#cardStage .os-card[data-deck="projects"]')].map(card => ({
            index: Number(card.dataset.deckIndex),
            classes: card.className,
            inert: card.inert,
            ariaHidden: card.getAttribute('aria-hidden'),
            box: (() => {
              const box=card.getBoundingClientRect();
              return {x:box.x,y:box.y,width:box.width,height:box.height,bottom:box.bottom};
            })()
          })).filter(card => card.ariaHidden === 'false'),
          title: document.querySelector('#projectHero .card-body h2, #aboutMeContent h1, #proChapter h2')?.textContent.trim() || null,
          mainCard: rect('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"]'),
          mainCardBody: rect('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .card-body'),
          mainCardBodyHeight: getComputedStyle(document.querySelector('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .card-body') || document.body).height,
          homeDeckArrows: [...document.querySelectorAll('.deck-arrow')].map((arrow) => rect(`#${arrow.id}`)),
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
          projectCardAction: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] [data-open]'),
          projectCardBodyHeight: getComputedStyle(document.querySelector('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] .card-body') || document.body).height,
          homeActions: [...document.querySelectorAll('#cardStage .os-card[data-deck="main"][data-type="profile"] .home-mobile-cta')].map((button) => {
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
          dock: rect('#ainourPill')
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
        const geometry = await measure(profile, name);
        profileResult.pages.push(geometry);
        report.pages.push(geometry);
        await page.screenshot({
          path: join(output, `${profile.name}-${name}.jpg`),
          quality: 86,
          animations: 'disabled'
        });
        if (name === 'me') {
          const french = page.locator('#aboutMeContent details[lang="fr"]').first();
          await french.locator('summary').click();
          assert.equal(await french.getAttribute('open'), '');
          await french.locator('summary').click();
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
          return {
            profile,
            id,
            route: window.NourOS?.getStatus().route,
            title: text('#projectHero .card-body h2'),
            description: text('#projectHero .card-body .card-desc'),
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
          assert.equal(overview.floatingTitle, overview.title, `${profile.name}/${id}: floating project title is missing`);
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
    const expectedNavigation = ['Home', 'About', 'Projects', 'Contact', 'Read'];
    const mobileNavigation = page.locator('.mobile-navigation');
    assert.deepEqual(await mobileNavigation.locator('a span').allInnerTexts(), expectedNavigation);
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
      `Both Home cards should be visible together on a phone: ${JSON.stringify(visibleHomePanels)}`);
    const homeActions = await page.locator('#cardStage .os-card[data-deck="main"][data-type="profile"] .home-mobile-cta').evaluateAll(buttons =>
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
    assert.equal(await page.locator('#cardStage .os-card[data-deck="main"][data-type="journey"]').count(), 0,
      'My Journey should be opened from the Me card, not shown as its own Home card');
    assert.equal(await page.locator('#cardStage .os-card[data-deck="main"][aria-hidden="false"]').count(), 2,
      'Both Home cards should be visible together on a phone');
    assert.equal(await mobileNavigation.locator('a[data-nav="home"]').getAttribute('aria-current'), 'page',
      'The Home card pair should keep Home selected instead of highlighting About or Projects');
    const navigationTargets = await mobileNavigation.locator('a').evaluateAll((links) => links.map((link) => {
      const box = link.getBoundingClientRect();
      return { width: box.width, height: box.height, href: link.getAttribute('href') };
    }));
    assert.ok(navigationTargets.every((target) => target.width >= 44 && target.height >= 44));
    const homeBottomPillDisplay = await page.locator('.carousel-foot').evaluate(element => getComputedStyle(element).display);
    assert.equal(homeBottomPillDisplay, 'none', 'The bottom section-navigation pill should be removed from Home on phones');
    await page.locator('#cardStage .os-card.pos-1[data-deck="main"] [data-open-deck]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects');
    assert.equal(await mobileNavigation.locator('a[data-nav="projects"]').getAttribute('aria-current'), 'page');
    const visibleProjectIndexes = async () => page.locator('#cardStage .os-card[data-deck="projects"][aria-hidden="false"]')
      .evaluateAll(cards => cards.map(card => Number(card.dataset.deckIndex)));
    assert.deepEqual(await visibleProjectIndexes(), [0, 1], 'The Projects deck should show its first pair');
    await page.setViewportSize({ width: 844, height: 390 });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profiles[2].insets });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(100);
    const landscapeProjectPair=await page.locator('#cardStage .os-card[data-deck="projects"][aria-hidden="false"]')
      .evaluateAll(cards=>cards.map(card=>{
        const box=card.getBoundingClientRect();
        return {index:Number(card.dataset.deckIndex),x:box.x,y:box.y,width:box.width,right:box.right};
      }));
    const landscapeProjectArrows=await page.locator('.deck-arrow').evaluateAll(arrows=>arrows.map(arrow=>{
      const box=arrow.getBoundingClientRect();
      return {display:getComputedStyle(arrow).display,x:box.x,right:box.right,y:box.y,height:box.height};
    }));
    assert.deepEqual(landscapeProjectPair.map(card=>card.index),[0,1]);
    assert.ok(landscapeProjectPair[1].x>=landscapeProjectPair[0].right&&
      Math.abs(landscapeProjectPair[1].y-landscapeProjectPair[0].y)<2&&
      landscapeProjectPair[1].right<=844);
    assert.ok(landscapeProjectArrows.length===2&&landscapeProjectArrows.every(arrow=>
      arrow.display==='grid'&&arrow.height===40&&Math.abs(arrow.y+arrow.height/2-195)<=2
    )&&landscapeProjectArrows[0].right<=landscapeProjectPair[0].x&&
      landscapeProjectArrows[1].x>=landscapeProjectPair[1].right,
    `Landscape Projects arrows should be centered outside the paired cards: ${JSON.stringify({landscapeProjectPair,landscapeProjectArrows})}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: profiles[0].insets });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')));
    await page.waitForTimeout(100);
    assert.deepEqual(await visibleProjectIndexes(),[0,1]);
    const projectArrows = await page.locator('.deck-arrow').evaluateAll(arrows => arrows.map(arrow => {
      const box=arrow.getBoundingClientRect();
      return {
        id:arrow.id,display:getComputedStyle(arrow).display,
        centerY:box.top+box.height/2,height:box.height
      };
    }));
    assert.ok(projectArrows.length===2&&projectArrows.every(arrow=>
      arrow.display==='grid'&&arrow.height===40&&Math.abs(arrow.centerY-422)<=2
    ),`Projects arrows should remain visible and vertically centered: ${JSON.stringify(projectArrows)}`);
    await page.locator('#deckNext').click();
    assert.deepEqual(await visibleProjectIndexes(), [2, 3], 'The next Projects page should advance by two cards');
    await page.locator('#deckPrev').click();
    assert.deepEqual(await visibleProjectIndexes(), [0, 1], 'The previous Projects page should return by two cards');
    await page.locator('#cardStage .os-card.pos-1[data-deck="projects"] [data-open]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/h2ops');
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
    await mobileNavigation.locator('a[data-nav="home"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await page.locator('#cardStage .os-card.pos-0[data-type="profile"] [data-open-journey]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route.startsWith('/journey'));
    await mobileNavigation.locator('a[data-nav="home"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await routeTo('/home');
    report.navigation = {
      labels: await mobileNavigation.locator('a span').allInnerTexts(),
      targets: navigationTargets,
      backRoute
    };

    await routeTo('/projects/acquisition');
    const overviewCarousel = await page.evaluate(() => {
      const stage = document.querySelector('#projectStage');
      const panels = [...document.querySelectorAll('#projectStage .pw-overview-window')];
      const title = document.querySelector('#projectOverviewTitle');
      return {
        title: title?.querySelector('h1')?.textContent.trim() || '',
        titleLabel: title?.querySelector('span')?.textContent.trim() || '',
        titleVisible: Boolean(title && getComputedStyle(title).display !== 'none'),
        heroVisible: getComputedStyle(document.querySelector('#projectHeroSlot')).display !== 'none',
        panels: panels.map(panel => ({
          title: panel.querySelector('h2')?.textContent.trim() || '',
          width: panel.getBoundingClientRect().width
        })),
        stage: { scrollWidth: stage.scrollWidth, clientWidth: stage.clientWidth },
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
    assert.ok(overviewCarousel.pagination.length === 3 &&
      overviewCarousel.pagination.every(button => button.width >= 44 && button.height >= 40));
    await page.locator('#projectOverviewPagination [data-overview-panel="value"]').tap();
    await page.waitForFunction(() =>
      document.querySelector('#projectOverviewPagination [data-overview-panel="value"]')?.getAttribute('aria-pressed') === 'true'
    );
    const carouselScroll = await page.locator('#projectStage').evaluate(element => element.scrollLeft);
    assert.ok(carouselScroll > 0, 'Selecting a project detail panel should advance the carousel');
    await page.locator('[data-project-flow]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/acquisition/flow');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects/acquisition');

    await mobileNavigation.locator('a[data-nav="reading"]').click();
    await page.waitForURL('**/read.html*');
    await page.waitForLoadState('domcontentloaded');
    const reading = await page.evaluate(() => ({
      viewport: [innerWidth, innerHeight],
      documentWidth: document.documentElement.scrollWidth,
      nav: [...document.querySelectorAll('.reading-head a')].map((link) => {
        const box = link.getBoundingClientRect();
        return {
          text: link.innerText.trim(),
          href: link.getAttribute('href'),
          rect: { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
        };
      })
    }));
    report.reading = reading;
    await page.screenshot({ path: join(output, 'phone-390x844-reading.jpg'), quality: 86, animations: 'disabled' });
    await page.locator('.reading-french summary').first().click();
    assert.equal(await page.locator('.reading-french').first().getAttribute('open'), '');
    await page.locator('.reading-exit').click();
    await page.waitForURL('**/index.html#/home');
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');

    report.pageErrors = [...new Set(report.pageErrors)];
    report.unexpectedRequests = [...new Set(report.unexpectedRequests)];
    await writeFile(join(output, 'measurements.json'), `${JSON.stringify(report, null, 2)}\n`);
    assert.deepEqual(report.pageErrors, []);
    assert.deepEqual(report.unexpectedRequests, []);
    assert.ok(report.pages.every((geometry) => geometry.nav.length === 5 && geometry.nav.every((item) => item.visible)));
    assert.ok(report.pages.every((geometry) => geometry.nav.every((item) => item.rect.width >= 44 && item.rect.height >= 44)));
    assert.ok(report.pages.filter((geometry) => geometry.pageName === 'home').every((geometry) => {
      const { profile, content } = geometry;
      const { mainCard, mainCardBody, homeActions } = content;
      const paired=profile.width<=760||profile.name==='short-landscape-844x390';
      return mainCard && mainCardBody &&
        mainCardBody.height <= (paired?mainCard.height*.31:Math.max(250,mainCard.height*.49)) + 1 &&
        homeActions.length === 2 &&
        homeActions.every((action) => action.y >= mainCardBody.y && action.y + action.height <= mainCardBody.bottom) &&
        content.homeDeckArrows.every((arrow) => !arrow || arrow.height === 0 || arrow.bottom <= mainCardBody.y);
    }), 'The Home Me card should keep both actions inside its reduced text panel');
    assert.ok(report.pages.filter((geometry) => geometry.pageName === 'home').every((geometry) => {
      const { profile, content } = geometry;
      const paired=profile.width<=760||profile.name==='short-landscape-844x390';
      if(!paired) return true;
      const panels=content.mainPanels.filter(panel=>panel.ariaHidden==='false');
      if(panels.length!==2) return false;
      if(profile.name==='short-landscape-844x390'){
        return panels[1].box.x>=panels[0].box.x+panels[0].box.width-1&&
          Math.abs(panels[1].box.y-panels[0].box.y)<2;
      }
      return panels[1].box.y>=panels[0].box.bottom-1&&panels[1].box.bottom<=content.dock.y;
    }), 'Compact Home layouts should show the Me and Projects cards together without colliding with Nupa');
    assert.ok(report.pages.filter((geometry) => geometry.pageName === 'projects').every((geometry) => {
      const { profile, content } = geometry;
      const { projectCard, projectCardBody, projectCardDescription, projectCardAction } = content;
      const paired=profile.width<=760||profile.name==='short-landscape-844x390';
      return projectCard && projectCard.height <= 430 && projectCardBody &&
        (!paired||projectCardBody.height<=projectCard.height*.31+1) &&
        projectCardDescription?.height > 0 && projectCardAction &&
        projectCardDescription.bottom <= projectCardAction.y &&
        projectCardDescription.y >= projectCardBody.y &&
        projectCardDescription.bottom <= projectCardBody.bottom &&
        projectCardAction.bottom <= projectCardBody.bottom &&
        projectCardAction.bottom <= projectCard.bottom;
    }), 'Mobile project cards should be compact, with descriptions above and actions inside the card footer');
    assert.ok(report.pages.every((geometry) => {
      const dock = geometry.content.dock;
      return !dock || geometry.mobileNavigation.bottom < dock.y;
    }));
    assert.ok(report.pages.every((geometry) => geometry.viewport.documentWidth <= geometry.viewport.width));
    assert.ok(report.projects.every((overview) => overview.flowCtaCount === 1 && overview.title && overview.description));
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
      const paired=profile.width<=760||profile.name==='short-landscape-844x390';
      if(!paired) return true;
      if(content.projectDeckArrows.length!==2||!content.projectDeckArrows.every(arrow=>
        arrow.display==='grid'&&Math.abs(arrow.y+arrow.height/2-viewport.height/2)<=3
      )) return false;
      const panels=content.projectPanels;
      if(panels.length===1) return panels[0].index===4;
      if(panels.length!==2||panels[1].index!==panels[0].index+1||panels[0].index%2!==0) return false;
      if(profile.name==='short-landscape-844x390'){
        return panels[1].box.x>=panels[0].box.x+panels[0].box.width-1&&
          Math.abs(panels[1].box.y-panels[0].box.y)<2&&
          panels[1].box.x+panels[1].box.width<=viewport.width;
      }
      return panels[1].box.y>=panels[0].box.bottom-1&&
        panels[1].box.bottom<=content.dock.y;
    }), 'Compact Projects layouts should show two project cards per page without colliding with Nupa');
    assert.equal(report.navigation.backRoute, '/contact');
    assert.ok(report.reading.nav.filter((link) => ['#about', '#experience', '#projects', '#contact'].includes(link.href)).every((link) => link.rect.height >= 44));
    console.log(`Mobile portfolio mock run completed across ${profiles.length} viewport profiles; report: ${join(output, 'measurements.json')}`);
  } finally {
    await browser.close();
  }
}

await main();
