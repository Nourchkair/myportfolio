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
    await page.waitForFunction(() => document.body.classList.contains('ready'));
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
          title: document.querySelector('#projectHero .card-body h2, #aboutMeContent h1, #proChapter h2')?.textContent.trim() || null,
          mainCard: rect('#cardStage .os-card.pos-0[data-deck="main"]'),
          mainCardBody: rect('#cardStage .os-card.pos-0[data-deck="main"] .card-body'),
          profileDescription: rect('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .card-position'),
          profileActions: [...document.querySelectorAll('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"] .home-mobile-actions .cta')].map((button) => {
            const box = button.getBoundingClientRect();
            return { label: button.innerText.trim(), x: box.x, y: box.y, width: box.width, height: box.height, bottom: box.bottom };
          }),
          selectedWorkDescription: rect('#cardStage .os-card.pos-0[data-deck="main"][data-type="projects"] .card-desc'),
          selectedWorkAction: rect('#cardStage .os-card.pos-0[data-deck="main"][data-type="projects"] [data-open-deck]'),
          projectDeckCard: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"]'),
          projectDeckBody: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] .card-body'),
          projectDeckDescription: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] .card-desc'),
          projectDeckAction: rect('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"] .card-cta'),
          homeAboutCta: rect('.home-mobile-cta'),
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
        if (name === 'home' && profile.width <= 1020) {
          const { mainCard: card, mainCardBody: body, profileDescription: description, profileActions: actions } = geometry.content;
          const compactLandscape=profile.name==='short-landscape-844x390';
          assert.ok(card&&body&&description?.height>0&&actions.length===2,
            `${profile.name}: home Me copy and both actions should be visible: ${JSON.stringify(geometry.content)}`);
          assert.ok(body.height<=card.height*(compactLandscape?0.62:0.5)+1&&
            description.bottom+8<=actions[0].y&&
            actions.every(button=>button.height>=40&&button.bottom<=body.bottom-4&&
              button.x>=body.x&&button.x+button.width<=body.x+body.width)&&
            Math.abs(actions[0].y-actions[1].y)<=1,
          `${profile.name}: home actions should be aligned at the bottom with clear space after the description: ${JSON.stringify({card,body,description,actions})}`);
        }
        if (name === 'projects' && profile.width <= 1020) {
          const { projectDeckCard: card, projectDeckBody: body, projectDeckDescription: description, projectDeckAction: action } = geometry.content;
          const compactLandscape=profile.name==='short-landscape-844x390';
          assert.ok(card&&body&&description?.height>0&&action?.height>=40,
            `${profile.name}: project card copy and CTA should both remain visible: ${JSON.stringify(geometry.content)}`);
          assert.ok(body.height<=card.height*(compactLandscape?0.58:0.36)+1&&action.bottom<=body.bottom-3&&
            action.x<=card.x+36&&action.y-description.bottom>=-2&&action.y-description.bottom<=24,
          `${profile.name}: project panel should be compact, with its lower-left CTA close to the description: ${JSON.stringify({card,body,description,action})}`);
        }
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
    const navigationTargets = await mobileNavigation.locator('a').evaluateAll((links) => links.map((link) => {
      const box = link.getBoundingClientRect();
      return { width: box.width, height: box.height, href: link.getAttribute('href') };
    }));
    assert.ok(navigationTargets.every((target) => target.width >= 44 && target.height >= 44));
    await mobileNavigation.locator('a[data-nav="contact"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/contact');
    await mobileNavigation.locator('a[data-nav="home"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await page.goBack();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/contact');
    const backRoute = await page.evaluate(() => window.NourOS?.getStatus().route);
    await routeTo('/home');
    const homeCard = page.locator('#cardStage .os-card.pos-0[data-deck="main"][data-type="profile"]');
    const homeGeometry = await homeCard.evaluate((card) => {
      const body = card.querySelector('.card-body').getBoundingClientRect();
      const description = card.querySelector('.card-position').getBoundingClientRect();
      const actions = [...card.querySelectorAll('.home-mobile-actions .cta')].map((button) => button.getBoundingClientRect());
      return {
        body: { top: body.top, bottom: body.bottom },
        description: { top: description.top, bottom: description.bottom, height: description.height },
        actions: actions.map((box) => ({ top: box.top, bottom: box.bottom, height: box.height }))
      };
    });
    assert.equal(homeGeometry.actions.length, 2, 'The mobile Me card should include About and Journey actions');
    assert.ok(homeGeometry.description.height > 0 && homeGeometry.description.bottom + 8 <= homeGeometry.actions[0].top,
      `The home summary should have breathing room before its actions: ${JSON.stringify(homeGeometry)}`);
    assert.ok(homeGeometry.actions.every((box) => box.height >= 40 && box.bottom <= homeGeometry.body.bottom - 4),
      `Both home actions should sit at the bottom of the card panel: ${JSON.stringify(homeGeometry)}`);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('#deckNext').click();
    await page.waitForFunction(() =>
      document.querySelector('#cardStage .os-card.card-slide-in[data-deck="main"]')?.dataset.type === 'projects'
    );
    await page.waitForTimeout(70);
    const forwardTransition = await page.locator('#cardStage .os-card.card-slide-in[data-deck="main"]').evaluate((card) => {
      const box = card.getBoundingClientRect();
      return { center: box.left + box.width / 2, viewportCenter: innerWidth / 2, running: card.getAnimations().some(animation => animation.playState === 'running') };
    });
    assert.ok(forwardTransition.running && forwardTransition.center > forwardTransition.viewportCenter + 24,
      `The next card should slide in from the right: ${JSON.stringify(forwardTransition)}`);
    await page.waitForFunction(() =>
      document.querySelector('#cardStage .os-card.pos-0[data-deck="main"]')?.dataset.type === 'projects' &&
      !document.querySelector('#cardStage .card-slide-in')
    );
    const selectedWorkGeometry = await page.locator('#cardStage .os-card.pos-0[data-deck="main"][data-type="projects"]').evaluate((card) => {
      const body = card.querySelector('.card-body').getBoundingClientRect();
      const description = card.querySelector('.card-desc').getBoundingClientRect();
      const action = card.querySelector('[data-open-deck]').getBoundingClientRect();
      return { body: { left: body.left, top: body.top, bottom: body.bottom, height: body.height },
        description: { y:description.y,height: description.height, text: card.querySelector('.card-desc').innerText },
        action: { left: action.left, top: action.top, bottom: action.bottom } };
    });
    assert.ok(selectedWorkGeometry.description.height >= 30 && selectedWorkGeometry.description.text.length >= 110,
      `The Selected Work card should show its longer description: ${JSON.stringify(selectedWorkGeometry)}`);
    assert.ok(selectedWorkGeometry.action.left <= selectedWorkGeometry.body.left + 20 &&
      selectedWorkGeometry.action.bottom <= selectedWorkGeometry.body.bottom - 4,
    `The project-deck button should sit in the panel's bottom-left corner: ${JSON.stringify(selectedWorkGeometry)}`);
    await page.screenshot({ path: join(output, 'phone-390x844-home-selected-work.jpg'), quality: 86, animations: 'disabled' });

    const projectCardArt = await page.locator('#cardStage .os-card.pos-0[data-deck="main"] .card-art').boundingBox();
    assert.ok(projectCardArt);
    await page.mouse.move(projectCardArt.x + projectCardArt.width * .72, projectCardArt.y + projectCardArt.height * .42);
    await page.mouse.down();
    await page.mouse.move(projectCardArt.x + projectCardArt.width * .72 + 100, projectCardArt.y + projectCardArt.height * .42, { steps: 4 });
    await page.mouse.up();
    await page.waitForFunction(() =>
      document.querySelector('#cardStage .os-card.card-slide-in[data-deck="main"]')?.dataset.type === 'profile'
    );
    await page.waitForTimeout(70);
    const backwardTransition = await page.locator('#cardStage .os-card.card-slide-in[data-deck="main"]').evaluate((card) => {
      const box = card.getBoundingClientRect();
      return { center: box.left + box.width / 2, viewportCenter: innerWidth / 2, running: card.getAnimations().some(animation => animation.playState === 'running') };
    });
    assert.ok(backwardTransition.running && backwardTransition.center < backwardTransition.viewportCenter - 24,
      `A right swipe should bring the previous card in from the left: ${JSON.stringify(backwardTransition)}`);
    await page.waitForFunction(() => !document.querySelector('#cardStage .card-slide-in'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reducedMotionStart = await page.locator('#cardStage .os-card.pos-0[data-deck="main"]').getAttribute('data-deck-index');
    await page.locator('#deckNext').click();
    await page.waitForFunction((previousIndex) =>
      document.querySelector('#cardStage .os-card.pos-0[data-deck="main"]')?.dataset.deckIndex !== previousIndex,
    reducedMotionStart);
    assert.equal(await page.locator('#cardStage .card-slide-in, #cardStage .card-slide-out').count(), 0,
      'Card navigation should not animate when reduced motion is requested');

    await mobileNavigation.locator('a[data-nav="projects"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/projects');
    const projectDeckGeometry = await page.locator('#cardStage .os-card.pos-0[data-deck="projects"][data-type="project"]').evaluate((card) => {
      const cardBox = card.getBoundingClientRect();
      const body = card.querySelector('.card-body').getBoundingClientRect();
      const description = card.querySelector('.card-desc').getBoundingClientRect();
      const action = card.querySelector('.card-cta').getBoundingClientRect();
      return {
        card: { height: cardBox.height, bottom: cardBox.bottom },
        body: { top: body.top, bottom: body.bottom, height: body.height },
        description: { bottom: description.bottom, height: description.height },
        action: { left: action.left, top: action.top, bottom: action.bottom }
      };
    });
    assert.ok(projectDeckGeometry.description.height > 0 &&
      projectDeckGeometry.body.height <= projectDeckGeometry.card.height * .36,
    `Project text panels should fit their copy instead of leaving a tall empty quarter-panel: ${JSON.stringify(projectDeckGeometry)}`);
    assert.ok(projectDeckGeometry.action.top - projectDeckGeometry.description.bottom <= 18 &&
      projectDeckGeometry.action.left <= 40 &&
      projectDeckGeometry.action.bottom <= projectDeckGeometry.body.bottom - 3,
    `The project CTA should sit close to the description at the panel's lower-left: ${JSON.stringify(projectDeckGeometry)}`);

    await mobileNavigation.locator('a[data-nav="home"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await routeTo('/home');
    await page.locator('.home-mobile-cta[data-open-about]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/me');
    await mobileNavigation.locator('a[data-nav="home"]').click();
    await page.waitForFunction(() => window.NourOS?.getStatus().route === '/home');
    await routeTo('/home');
    report.navigation = {
      labels: await mobileNavigation.locator('a span').allInnerTexts(),
      targets: navigationTargets,
      backRoute
    };

    await routeTo('/projects/acquisition');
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
    assert.equal(report.navigation.backRoute, '/contact');
    assert.ok(report.reading.nav.filter((link) => ['#about', '#experience', '#projects', '#contact'].includes(link.href)).every((link) => link.rect.height >= 44));
    console.log(`Mobile portfolio mock run completed across ${profiles.length} viewport profiles; report: ${join(output, 'measurements.json')}`);
  } finally {
    await browser.close();
  }
}

await main();
