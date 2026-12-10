const checks = [];
const check = (name, pass, detail = {}) => checks.push({ name, pass: Boolean(pass), detail });
const base = 'http://127.0.0.1:8771';
const api = 'http://127.0.0.1:8805';

const plain = await openTab(`${base}/?v=${Date.now()}`);
await plain.setViewportSize({ width: 1440, height: 900 });
await plain.waitForSelector('#introChoices [data-explore="independent"]', { timeout: 15000 });
const plainBefore = await plain.evaluate(() => ({
  aiHidden: document.querySelector('[data-explore="ai"]')?.hidden,
  independentVisible: !document.querySelector('[data-explore="independent"]')?.hidden,
  panel: Boolean(document.querySelector('#ainourPanel'))
}));
check('plain portfolio defaults to independent exploration', plainBefore.aiHidden === true && plainBefore.independentVisible === true && plainBefore.panel === false, plainBefore);
await plain.waitForTimeout(3200);
const plainWaiting = await plain.evaluate(() => ({
  introDone: document.querySelector('#enterScreen')?.classList.contains('done'),
  ready: document.body.classList.contains('ready'),
  choiceVisible: Boolean(document.querySelector('#introChoices [data-explore="independent"]')) && !document.querySelector('#introChoices [data-explore="independent"]').hidden
}));
check('opening waits for an explicit choice instead of auto-entering', plainWaiting.introDone === false && plainWaiting.ready === false && plainWaiting.choiceVisible === true, plainWaiting);
await plain.locator('[data-explore="independent"]').click();
await plain.waitForTimeout(900);
const plainAfter = await plain.evaluate(() => ({
  introDone: document.querySelector('#enterScreen')?.classList.contains('done'),
  ready: document.body.classList.contains('ready'),
  aiPanel: Boolean(document.querySelector('#ainourPanel'))
}));
check('independent choice enters without an AI panel', plainAfter.introDone === true && plainAfter.ready === true && plainAfter.aiPanel === false, plainAfter);

const beta = await openTab(`${base}/?ainour=dev&ainour-api=${encodeURIComponent(api)}&v=${Date.now()}`);
await beta.setViewportSize({ width: 1440, height: 900 });
await beta.waitForSelector('#introChoices [data-explore="ai"]:not([hidden])', { timeout: 20000 });
await beta.evaluate(() => {
  localStorage.removeItem('ainour:consent');
  sessionStorage.removeItem('ainour:key');
  localStorage.setItem('ainour:locale', 'en');
  localStorage.removeItem('ainour:session');
  localStorage.removeItem('ainour:owner');
});
await beta.reload({ ignoreCache: true });
await beta.waitForSelector('#introChoices [data-explore="ai"]:not([hidden])', { timeout: 20000 });
await beta.waitForTimeout(3200);
const betaWaiting = await beta.evaluate(() => {
  const cards = [...document.querySelectorAll('#introChoices .intro-choice')].filter((card) => !card.hidden);
  const greeting = document.querySelector('.intro-depth-text > strong')?.getBoundingClientRect();
  const firstCard = cards[0]?.getBoundingClientRect();
  return {
    introDone: document.querySelector('#enterScreen')?.classList.contains('done'),
    ready: document.body.classList.contains('ready'),
    cardCount: cards.length,
    cardTexts: cards.map((card) => card.innerText.trim()),
    cardsBelowGreeting: Boolean(greeting && firstCard && firstCard.top >= greeting.bottom - 2),
    cardsInsideIntro: Boolean(document.querySelector('#enterScreen #introChoices')),
    cardsTopmost: cards.every((card) => {
      const r = card.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(top && (top === card || card.contains(top)));
    }),
    noteVisible: (() => {
      const note = document.querySelector('.intro-choice-note');
      if (!note) return false;
      const style = getComputedStyle(note);
      return Number(style.opacity) > 0.9 && note.getBoundingClientRect().height > 0;
    })(),
    depthLayerHidden: getComputedStyle(document.querySelector('.intro-fg')).display === 'none',
    welcomeAboveOverlays: Number(getComputedStyle(document.querySelector('.intro-welcome')).zIndex) > Math.max(
      Number(getComputedStyle(document.querySelector('.intro-shade')).zIndex),
      Number(getComputedStyle(document.querySelector('.intro-glow')).zIndex),
      Number(getComputedStyle(document.querySelector('.intro-grain')).zIndex)
    )
  };
});
check('beta opening waits for a choice and shows two unobstructed panel cards', betaWaiting.introDone === false && betaWaiting.ready === false && betaWaiting.cardCount === 2 && betaWaiting.cardsBelowGreeting === true && betaWaiting.cardsInsideIntro === true && betaWaiting.cardsTopmost === true && betaWaiting.noteVisible === true && betaWaiting.depthLayerHidden === true && betaWaiting.welcomeAboveOverlays === true, betaWaiting);
check('opening cards remain in English', betaWaiting.cardTexts.some((text) => /Explore independently/i.test(text)) && betaWaiting.cardTexts.some((text) => /Explore with Nupa/i.test(text)) && !betaWaiting.cardTexts.some((text) => /Explorer/i.test(text)), betaWaiting.cardTexts);
await beta.locator('[data-explore="ai"]').click();
await beta.waitForSelector('#ainourConsent:not([hidden])', { timeout: 15000 });
const consent = await beta.evaluate(() => ({
  introDone: document.querySelector('#enterScreen')?.classList.contains('done'),
  panelHidden: document.querySelector('#ainourPanel').hidden,
  consentVisible: !document.querySelector('#ainourConsent').hidden,
  consentModal: Boolean(document.querySelector('#ainourConsent .ainour-consent-modal')),
  blur: getComputedStyle(document.querySelector('#ainourConsent')).backdropFilter,
  overlayBg: getComputedStyle(document.querySelector('#ainourConsent')).backgroundColor,
  modalBg: getComputedStyle(document.querySelector('.ainour-consent-modal')).backgroundColor,
  buttonBgImage: getComputedStyle(document.querySelector('#ainourConsentBtn')).backgroundImage,
  buttonColor: getComputedStyle(document.querySelector('#ainourConsentBtn')).color,
  gateHidden: document.querySelector('#ainourGate').hidden,
  welcome: document.querySelector('#ainourConsentIntro').innerText,
  lede: document.querySelector('#ainourConsentLede').innerText,
  disclosure: document.querySelector('#ainourConsentPrivacy').innerText,
  statement: document.querySelector('#ainourConsentStatement').innerText,
  button: document.querySelector('#ainourConsentBtn').innerText.trim(),
  buttonAria: document.querySelector('#ainourConsentBtn').getAttribute('aria-label'),
  checkboxCount: document.querySelectorAll('#ainourConsent input[type="checkbox"]').length,
  acceptDisabled: document.querySelector('#ainourConsentBtn').disabled,
  choice: document.querySelector('#introChoices [data-explore="ai"]').innerText.trim(),
  pill: document.querySelector('#ainourPillLabel')?.innerText.trim(),
  tagline: document.querySelector('#ainourTagline')?.innerText.trim(),
  links: [...document.querySelectorAll('#ainourConsentStatement a')].map((link) => link.getAttribute('href'))
}));
check('AI choice opens a centered consent modal outside the chat', consent.introDone === true && consent.panelHidden === true && consent.consentVisible === true && consent.consentModal === true && /blur/i.test(consent.blur) && consent.gateHidden === true, consent);
check('opening choice and companion use Nupa branding', /explore with nupa/i.test(consent.choice) && !/AI Nour/i.test(consent.choice) && consent.pill === 'Nupa' && /intelligent portfolio companion/i.test(consent.tagline), { choice: consent.choice, pill: consent.pill, tagline: consent.tagline });
check('consent opens with a short Meet Nupa introduction', /Meet Nupa\./i.test(consent.welcome) && /AI companion/i.test(consent.lede) && !/live, interactive, personalized/i.test(consent.welcome), { welcome: consent.welcome, lede: consent.lede });
check('consent uses one affirmative action with linked age, Terms and Privacy statement', consent.checkboxCount === 0 && consent.acceptDisabled === false && /18 or older/i.test(consent.statement) && /Terms of Use/i.test(consent.statement) && /Privacy Policy/i.test(consent.statement), { checkboxCount: consent.checkboxCount, acceptDisabled: consent.acceptDisabled, statement: consent.statement });
check('consent button is the affirmative action', /Let's explore/i.test(consent.button) && consent.buttonAria === consent.button, { button: consent.button, buttonAria: consent.buttonAria, statement: consent.statement });
check('consent button text has strong contrast', /linear-gradient/i.test(consent.buttonBgImage) && !/255, 255, 255/.test(consent.buttonColor) && !/rgba\(0, 0, 0, 0\)/.test(consent.buttonBgImage), { buttonBgImage: consent.buttonBgImage, buttonColor: consent.buttonColor });
check('consent modal is light transparent glass, not a dark slab', /rgba\(255, 255, 255/.test(consent.modalBg) && /rgba\(2, 6, 9, 0\.3\)/.test(consent.overlayBg), { modalBg: consent.modalBg, overlayBg: consent.overlayBg });
check('consent discloses Gemini processing, default expiry, admin access and sensitive-data guidance', /Google Gemini/i.test(consent.disclosure) && /microphone audio/i.test(consent.disclosure) && /7 days/i.test(consent.disclosure) && /cleanup may be delayed/i.test(consent.disclosure) && /administrator/i.test(consent.disclosure) && /Avoid sensitive/i.test(consent.disclosure), { disclosure: consent.disclosure });
check('consent carries legal links', consent.links.includes('/terms/') && consent.links.includes('/privacy/'), consent.links);
await beta.locator('#ainourConsent [data-site-language-toggle]').click();
await beta.waitForTimeout(150);
const consentFr = await beta.evaluate(() => ({
  locale: document.querySelector('#ainourConsent [data-site-language-toggle]')?.textContent.trim(),
  kicker: document.querySelector('#ainourConsentKicker')?.innerText.trim(),
  welcome: document.querySelector('#ainourConsentIntro')?.innerText.trim(),
  lede: document.querySelector('#ainourConsentLede')?.innerText.trim(),
  disclosure: document.querySelector('#ainourConsentPrivacy')?.innerText.trim(),
  statement: document.querySelector('#ainourConsentStatement')?.innerText.trim(),
  button: document.querySelector('#ainourConsentBtn')?.innerText.trim(),
  checkboxCount: document.querySelectorAll('#ainourConsent input[type="checkbox"]').length,
  buttonDisabled: document.querySelector('#ainourConsentBtn')?.disabled
}));
check('French consent is localized as one affirmative action', consentFr.locale === 'FR' && /compagnon de portfolio IA/i.test(consentFr.kicker) && /Voici Nupa/i.test(consentFr.welcome) && /Google Gemini/i.test(consentFr.disclosure) && /7 jours/i.test(consentFr.disclosure) && /nettoyage peut être retardé/i.test(consentFr.disclosure) && /administrateur/i.test(consentFr.disclosure) && /18 ans ou plus/i.test(consentFr.statement) && /Conditions d’utilisation/i.test(consentFr.statement) && /Politique de confidentialité/i.test(consentFr.statement) && /Explorons/i.test(consentFr.button) && consentFr.checkboxCount === 0 && !consentFr.buttonDisabled, consentFr);
await beta.locator('#ainourConsent [data-site-language-toggle]').click();
await beta.waitForTimeout(150);
await beta.locator('#ainourConsentBtn').click();
await beta.waitForSelector('#ainourTour:not([hidden])', { timeout: 15000 });
const accepted = await beta.evaluate(() => ({
  consent: JSON.parse(localStorage.getItem('ainour:consent') || '{}'),
  tourVisible: !document.querySelector('#ainourTour').hidden,
  consentHidden: document.querySelector('#ainourConsent').hidden,
  tourTitle: document.querySelector('#ainourTourTitle')?.innerText.trim(),
  tourDetails: document.querySelector('#ainourTourDetails')?.innerText.trim(),
  emphasisVisible: !document.querySelector('#ainourPresentationFocusLabel')?.hidden,
  estimateVisible: !document.querySelector('#ainourPresentationEstimate')?.hidden,
  primary: document.querySelector('#ainourTourStart')?.innerText.trim()
}));
check('one affirmative action records fresh v2.1 age, Terms and Privacy acceptance and opens the unified tour panel',
  accepted.consent.version === '2026-12-08-v2.1' && accepted.consent.age18 === true && accepted.consent.terms === true && accepted.consent.privacy === true && accepted.consent.acceptedAction === 'lets_explore' && accepted.tourVisible === true && accepted.consentHidden === true &&
  /Explore with Nupa/i.test(accepted.tourTitle) && /whole portfolio/i.test(accepted.tourDetails) && accepted.emphasisVisible === true && accepted.estimateVisible === true && /Start voice tour/i.test(accepted.primary),
  accepted);

const indie = await openTab(`${base}/?ainour=dev&ainour-api=${encodeURIComponent(api)}&v=${Date.now()}`);
await indie.setViewportSize({ width: 1440, height: 900 });
await indie.waitForSelector('#introChoices [data-explore="independent"]', { timeout: 30000 });
await indie.evaluate((key) => {
  localStorage.setItem('ainour:consent', JSON.stringify({ version: '2026-12-08-v2.1', age18: true, terms: true, privacy: true, acceptedAction: 'lets_explore', acceptedAt: new Date().toISOString() }));
  sessionStorage.setItem('ainour:key', key);
  localStorage.setItem('ainour:locale', 'en');
  localStorage.removeItem('ainour:session');
  localStorage.removeItem('ainour:owner');
}, '__LOCAL_PROTOTYPE_KEY__');
await indie.reload({ ignoreCache: true });
await indie.waitForSelector('#introChoices [data-explore="independent"]', { timeout: 20000 });
await indie.locator('[data-explore="independent"]').click();
await indie.waitForFunction(() => document.body.classList.contains('ready'), { timeout: 20000 });
await indie.waitForTimeout(600);
const indieState = await indie.evaluate(() => ({
  panelHidden: document.querySelector('#ainourPanel')?.hidden,
  consentHidden: document.querySelector('#ainourConsent')?.hidden,
  pill: Boolean(document.querySelector('#ainourPill')),
  ready: document.body.classList.contains('ready')
}));
check('independent entry never opens the Nupa chat panel', indieState.panelHidden === true && indieState.consentHidden === true && indieState.ready === true, indieState);

const ready = await openTab(`${base}/?ainour=dev&ainour-api=${encodeURIComponent(api)}&v=${Date.now()}`);
await ready.setViewportSize({ width: 1440, height: 900 });
await ready.waitForSelector('#introChoices [data-explore="ai"]:not([hidden])', { timeout: 30000 });
await ready.evaluate((key) => {
  localStorage.setItem('ainour:consent', JSON.stringify({ version: '2026-12-08-v2.1', age18: true, terms: true, privacy: true, acceptedAction: 'lets_explore', acceptedAt: new Date().toISOString() }));
  sessionStorage.setItem('ainour:key', key);
  localStorage.setItem('ainour:locale', 'en');
  localStorage.removeItem('ainour:session');
  localStorage.removeItem('ainour:owner');
}, '__LOCAL_PROTOTYPE_KEY__');
await ready.reload({ ignoreCache: true });
await ready.waitForSelector('#introChoices [data-explore="ai"]:not([hidden])', { timeout: 20000 });
await ready.locator('[data-explore="ai"]').click();
await ready.waitForSelector('#ainourTour:not([hidden])', { timeout: 30000 });
await ready.waitForTimeout(400);
const aiExplore = await ready.evaluate(() => ({
  assistantMessages: [...document.querySelectorAll('.ainour-msg.assistant')].map((message) => message.innerText),
  panelHidden: document.querySelector('#ainourPanel')?.hidden,
  bodyHidden: document.querySelector('#ainourBody')?.hidden,
  consentHidden: document.querySelector('#ainourConsent')?.hidden,
  gateHidden: document.querySelector('#ainourGate')?.hidden,
  title: document.querySelector('#ainourTourTitle')?.innerText.trim(),
  copy: document.querySelector('#ainourTourCopy')?.innerText.trim(),
  start: document.querySelector('#ainourTourStart')?.innerText.trim(),
  text: document.querySelector('#ainourTourText')?.innerText.trim(),
  dismiss: document.querySelector('#ainourTourDismiss')?.innerText.trim(),
  links: [...document.querySelectorAll('#ainourTourLegal a')].map((link) => link.getAttribute('href'))
}));
check('AI choice opens the voice-tour panel without opening chat', aiExplore.panelHidden === true && aiExplore.bodyHidden === true && aiExplore.consentHidden === true && aiExplore.gateHidden === true && aiExplore.assistantMessages.length === 0 && aiExplore.title === 'Explore with Nupa.' && /microphone/i.test(aiExplore.copy) && /Google Gemini/i.test(aiExplore.copy) && /7 days/i.test(aiExplore.copy) && aiExplore.start === 'Allow microphone and start' && aiExplore.text === 'Use text chat instead' && aiExplore.dismiss === 'Not now' && aiExplore.links.includes('/privacy/') && aiExplore.links.includes('/terms/'), aiExplore);
await ready.locator('#ainourTourText').click();
await ready.waitForSelector('#ainourBody:not([hidden])', { timeout: 30000 });
await ready.waitForTimeout(500);
const aiPanel = await ready.evaluate(() => ({
  panelHidden: document.querySelector('#ainourPanel')?.hidden,
  bodyVisible: !document.querySelector('#ainourBody').hidden,
  consentHidden: document.querySelector('#ainourConsent')?.hidden,
  tourHidden: document.querySelector('#ainourTour')?.hidden
}));
check('Use text chat opens the Nupa panel on demand', aiPanel.panelHidden === false && aiPanel.bodyVisible === true && aiPanel.consentHidden === true && aiPanel.tourHidden === true, aiPanel);
const entryState = await ready.evaluate(() => ({
  hash: location.hash,
  barVisible: Boolean(document.querySelector('.ai-pres-bar')),
  presentationActive: window.NourOS?.getPresentationState?.()?.presentation?.active === true,
  projectOpen: Boolean(document.querySelector('.project-overlay.open'))
}));
check('voice-tour entry stays on the main view and does not auto-start a presentation', !/acquisition/i.test(entryState.hash) && entryState.barVisible === false && entryState.presentationActive === false, entryState);
await ready.evaluate(() => document.querySelector('[data-ainour="locale"]').click());
await ready.waitForTimeout(150);
const french = await ready.evaluate(() => ({
  locale: document.querySelector('#ainourLocale')?.innerText.trim(),
  tagline: document.querySelector('#ainourTagline')?.innerText.trim(),
  placeholder: document.querySelector('#ainourInput')?.getAttribute('placeholder'),
  inputLabel: document.querySelector('#ainourInput')?.getAttribute('aria-label'),
  reset: document.querySelector('#ainourReset')?.innerText.trim(),
  openingChoice: document.querySelector('#introChoices [data-explore="ai"]')?.textContent.trim(),
  disclaimer: document.querySelector('#ainourDisclaimer')?.innerText
}));
check('French companion UI uses Nupa branding while opening cards stay English', french.locale === 'FR' && /compagnon de portfolio intelligent/i.test(french.tagline) && /Posez une question sur Nour/.test(french.placeholder) && /Message à Nupa/.test(french.inputLabel) && /^nouveau$/i.test(french.reset) && /explore with nupa/i.test(french.openingChoice) && !/explorer avec nupa/i.test(french.openingChoice) && /Nupa peut se tromper/.test(french.disclaimer), french);
const errors = (await ready.console.logs()).filter((entry) => entry.type === 'error');
check('opening experience has no console errors', errors.length === 0, { errors: errors.map((entry) => entry.text || entry.message || String(entry)) });

console.log(JSON.stringify({ generatedAt: new Date().toISOString(), passed: checks.filter((item) => item.pass).length, failed: checks.filter((item) => !item.pass).length, total: checks.length, checks }, null, 2));
