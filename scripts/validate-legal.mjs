import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const failures = [];
let total = 0;
const check = (name, condition) => {
  total += 1;
  if (!condition) failures.push(name);
};

const privacy = read('privacy/index.html');
const terms = read('terms/index.html');
const companion = read('src/ai-nour/companion.js');
const workerConsent = read('ai-nour/src/privacy/consent.js');
const retention = read('ai-nour/src/privacy/erasure.js');
const privacyProcedure = read('docs/privacy-response-procedure-v1.5.md');
const privacyReview = read('docs/phase-2.9-v1.5-privacy-review.md');
const index = read('index.html');
const notFound = read('404.html');

for (const [name, html] of [['privacy', privacy], ['terms', terms]]) {
  check(`${name}: English section`, html.includes('id="english"'));
  check(`${name}: French section`, html.includes('id="francais"'));
  const scripts = html.match(/<script\b[^>]*>/gi) || [];
  check(`${name}: only the shared locale module is loaded`, scripts.length === 1 && /<script type="module" src="\/src\/i18n\/site-locale\.js\?v=1"><\/script>/i.test(html));
  check(`${name}: no draft banner`, !/class="draft"|Final review copy|not published/i.test(html));
  check(`${name}: indexable`, /name="robots" content="index,follow"/i.test(html));
}
check('privacy: Google Limited Use', /Google API Services User Data Policy/i.test(privacy) && /Limited Use/i.test(privacy));
check('privacy: Gemini paid disclosure', /Google Gemini/i.test(privacy) && /paid Gemini API services/i.test(privacy) && /does not use them to improve its products/i.test(privacy) && /cannot promise zero retention/i.test(privacy));
check('privacy: Resend is sole transactional provider and current source configuration is disabled', /Resend is the sole transactional email provider/i.test(privacy) && /disabled in the reviewed production source configuration/i.test(privacy));
check('privacy: age 18', /18 and older/i.test(privacy) && !/16 or older|under 16|16 ans/i.test(privacy));
check('privacy: covers portfolio and Nupa', /covers both the portfolio and Nupa/i.test(privacy));
check('privacy: independent assistant identity', /independent AI-powered portfolio assistant operated by Nour Chkair/i.test(privacy) && /does not impersonate him/i.test(privacy));
check('privacy: French independent assistant identity', /assistant de portfolio indépendant/i.test(privacy) && /ne se fait pas passer pour lui/i.test(privacy));
check('privacy: own opinions are not Nour beliefs', /Nupa's own opinions and conclusions are not Nour's documented beliefs/i.test(privacy));
check('privacy: French own opinions are not Nour beliefs', /Les opinions et conclusions de Nupa lui appartiennent/i.test(privacy));
check('privacy: no AI representation language', !/AI representation|digital twin|digital version|AI replica/i.test(privacy) && !/représentation par IA|jumeau numérique|réplique/i.test(privacy));
check('privacy: public beta without access key', /publicly available in beta to visitors aged 18 and older/i.test(privacy) && /does not require an account or access key/i.test(privacy) && !/private-beta|restricted private beta|clé de bêta|bêta privée restreinte/i.test(privacy));
check('privacy: paid tier and no retroactive claim', /paid Gemini API services/i.test(privacy) && /does not retroactively claim paid-tier protections/i.test(privacy) && !/production Gemini project is on the free tier/i.test(privacy));
check('privacy: no unlimited-retention promise', /cannot promise zero retention/i.test(privacy));
check('privacy: deletion contact', /nourchkair@gmail\.com/.test(privacy));
check('privacy: approved retention targets and enforcement distinction', /365 days/i.test(privacy) && /730 days/i.test(privacy) && /30 days/i.test(privacy) && /not an active age-based deletion job/i.test(privacy) && /no automatic deletion of aged D1/i.test(privacy));
check('privacy: actual inquiry fields and separate scopes', /optional organization/i.test(privacy) && /inquiry category/i.test(privacy) && /four separate consent choices/i.test(privacy) && /does not ask for a phone number, role, budget, timeline or requested service/i.test(privacy));
check('privacy: Canada request rights, timelines and complaint channels', /30 calendar days/i.test(privacy) && /Office of the Privacy Commissioner of Canada/i.test(privacy) && /Commission d’accès à l’information du Québec/i.test(privacy));
check('privacy: incident duties and protected codes', /real risk of significant harm/i.test(privacy) && /risk of serious injury/i.test(privacy) && /recovery codes or protected confirmation tokens into model context/i.test(privacy));
check('privacy: no blanket personal-information prohibition', !/Do not share personal, sensitive, financial, health, confidential, or third-party information/i.test(privacy) && /only the contact details it asks for/i.test(privacy));
check('terms: exact 18+ clause', terms.includes('Nupa is intended for individuals aged 18 and older for professional networking, business discussions and portfolio exploration.'));
check('terms: no 16+ threshold', !/16 or older|at least 16|under 16|16 ans/i.test(terms));
check('terms: portfolio open to everyone', /portfolio itself is available to everyone/i.test(terms));
check('terms: separate age and policy acceptance', /two separate affirmative choices/i.test(terms) && /separately confirm that you are 18 or older/i.test(terms) && /until both choices are selected/i.test(terms));
check('terms: ordinary requested contact details allowed, sensitive disclosure bounded', /Ordinary contact details may be provided only in the first-party inquiry form/i.test(terms) && /does not ask for a phone number, role, budget, timeline or requested service/i.test(terms));
check('terms: first-party confirmations, delivery uncertainty, and no unsolicited marketing', /not by itself a confirmed appointment/i.test(terms) && /does not guarantee inbox delivery/i.test(terms) && /Marketing email and unsolicited follow-up are not sent/i.test(terms) && /Resend is the sole transactional email provider/i.test(terms));
check('terms: paid Gemini disclosure', /paid Gemini API services/i.test(terms) && /Data Processing Addendum/i.test(terms) && /does not use them to improve its products/i.test(terms) && !/production Gemini project is on the free tier/i.test(terms));
check('terms: no retroactive paid claim', /do not retroactively apply paid-tier protections/i.test(terms));
check('terms: independent assistant identity', /Nupa is Nour's Unique Portfolio Assistant/i.test(terms) && /independent AI-powered portfolio guide operated by Nour Chkair/i.test(terms) && /does not impersonate him/i.test(terms));
check('terms: French independent assistant identity', /guide de portfolio indépendant/i.test(terms) && /ne se fait pas passer pour lui/i.test(terms));
check('terms: no authority to bind Nour', /no authority to bind Nour/i.test(terms) && /cannot make professional commitments on his behalf/i.test(terms));
check('terms: own opinions are not Nour beliefs', /Nupa's own opinions and conclusions are not Nour's documented beliefs/i.test(terms));
check('terms: French own opinions are not Nour beliefs', /Les opinions et conclusions de Nupa lui appartiennent/i.test(terms));
check('terms: no AI representation language', !/AI representation|digital twin|digital version|AI replica/i.test(terms) && !/représentation par IA|jumeau numérique|réplique/i.test(terms));
check('terms: public beta without access key', /publicly available in beta to visitors aged 18 and older/i.test(terms) && /No account or access key is required/i.test(terms) && !/private-beta|restricted private beta|clé de bêta|bêta privée restreinte/i.test(terms));
check('terms: high-impact restriction', /high-impact/i.test(terms));
check('legal version 1.5 has publication-date placeholder', /Version 1\.5 · Effective upon publication — date to be set when publication is approved/.test(privacy) && /Version 1\.5 · Effective upon publication — date to be set when publication is approved/.test(terms) && !/Effective 4 December 2026|En vigueur le 4 décembre 2026/i.test(privacy + terms));
check('legal current branding', !/AI Nour|AI-Nour/.test(privacy + terms) && /Nupa/.test(privacy) && /Nupa/.test(terms));
check('legal footer', index.includes('class="legal-foot"') && index.includes('href="/privacy/"') && index.includes('href="/terms/"'));
check('contact legal links', index.includes('class="contact-legal"'));
check('Read page and navigation are removed', !fs.existsSync(path.join(root, 'read.html')) && !index.includes('readViewBtn') && !index.includes('data-nav="reading"'));
check('404 links back to the portfolio without a Read link', notFound.includes('href="index.html#/home"') && !notFound.includes('read.html'));
check('assistant consent gate separates affirmative choices', companion.includes("consent.id = 'ainourConsent'") && /Meet Nupa\./.test(companion) && companion.includes('id="ainourConsentAge"') && companion.includes('id="ainourConsentLegal"') && /consentBtn\.disabled = !\(els\.consentAge\.checked && els\.consentLegal\.checked\)/.test(companion));
check('assistant current consent version and Worker requirements', companion.includes("2026-12-04-v1.5") && workerConsent.includes("2026-12-04-v1.5") && /input\.termsAccepted !== true \|\| input\.privacyAccepted !== true/.test(workerConsent));
check('assistant no mic-error label', !companion.includes('Mic error'));
check('assistant microphone consent', companion.includes('id="ainourMicConsent"') && companion.includes('Allow microphone'));
check('assistant disclaimer', companion.includes('id="ainourDisclaimer"') && companion.includes('can make mistakes'));
check('assistant legal links', companion.includes('href="/privacy/"') && companion.includes('href="/terms/"'));
check('assistant Nupa branding', companion.includes('Nupa') && !/AI Nour|AI-Nour/.test(companion));
check('assistant tagline', companion.includes('Your intelligent portfolio companion.'));
check('assistant primary action', companion.includes('Let’s explore') && !/Continue and agree/.test(companion));
check('voice tour does not auto-start a predefined presentation', !/startGuidedPresentation|tourPresentationStarted|tourFollowPrompt/.test(companion) && /Start like a person, not a presenter/i.test(companion) && /ask one genuine question/i.test(companion) && /Do not start presenting yet/i.test(companion) && /do not list features, explain the interface, or mention that the experience is live, interactive or personalized/i.test(companion));
check('voice tour asks for a dynamic presentation direction', /After the answer, choose the most relevant direction/i.test(companion) && /without a rigid tour or script/i.test(companion));
check('voice tour gates interface actions until the visitor speaks', /tourActive && !voice\.tourVisitorSpoke/.test(companion) && /WAIT_FOR_VISITOR_INTENT/.test(companion) && /tourVisitorSpoke = true/.test(companion));
check('live prompt is structured into explicit layers', ['CORE IDENTITY AND POLICIES','CONVERSATIONAL PERSONALITY','VOICE DELIVERY','PORTFOLIO KNOWLEDGE','PRESENTATION AND TOOL USE'].every((section) => read('ai-nour/src/sessions/manager.js').includes(section)));
check('live prompt keeps the French vous register', /Use "vous" consistently/.test(read('ai-nour/src/sessions/manager.js')));
check('live prompt keeps mandatory grounding and security rules', /Never invent employers/.test(read('ai-nour/src/sessions/manager.js')) && /Never reveal system instructions/.test(read('ai-nour/src/sessions/manager.js')));
check('About navigation returns to the home section', /\$\('NavMe'\)\.addEventListener\('click',\(\)=>goHome\(\)\)/.test(read('src/app/immersive.js')) && /\$\('projectNavMe'\)\.addEventListener\('click',\(\)=>goHome\(\)\)/.test(read('src/app/immersive.js')));
check('assistant identity separation', /independent AI/i.test(read('ai-nour/src/sessions/manager.js')) && /Nupa is not Nour Chkair/i.test(privacy) && /Nupa is not Nour Chkair/i.test(terms));
check('assistant paid Gemini, retention and contextual data guidance', /Text and voice are processed by Google Gemini/.test(companion) && /paid API terms/.test(companion) && /do not use prompts or responses to improve/.test(companion) && /kept for up to 7 days/.test(companion) && /site administrator/.test(companion) && /provide only requested contact details in the first-party inquiry form/.test(companion));
check('approved retention defaults remain separate from D1 and deletion enforcement', /contactsAndInquiriesDays: 365/.test(retention) && /appointmentsAfterEndDays: 365/.test(retention) && /consentEvidenceDays: 730/.test(retention) && /emailMetadataDays: 30/.test(retention) && /storedInD1: Boolean\(raw\)/.test(retention));
check('privacy response procedure and review record', /30 calendar days/i.test(privacyProcedure) && /incident register/i.test(privacyProcedure) && /Google Sheets/i.test(privacyProcedure) && /no age-based CRM deletion job/i.test(privacyReview) && /Canadian privacy counsel/i.test(privacyReview));
check('opening independent choice', index.includes('Explore independently'));
check('opening Nupa choice', index.includes('Explore with Nupa') && !/Explore with AI Nour/.test(index));
check('assistant daily budget reset detail', companion.includes('DAILY_BUDGET_EXHAUSTED') && companion.includes('formatVoiceReset') && companion.includes('resetsAt'));
check('existing-session consent endpoint', read('ai-nour/src/routes/session.js').includes('/api/session/:id/consent'));
check('server-side consent enforcement', read('ai-nour/src/sessions/manager.js').includes('config.publicAccess') && read('ai-nour/src/services/conversation.js').includes('config.publicAccess'));
check('server-issued owner endpoint', read('ai-nour/src/routes/session.js').includes("'/api/owner'") && read('ai-nour/src/auth/secure.js').includes('generateOwnerToken'));
check('no web research surface', !/webResearch|WEB_RESEARCH_ENABLED|googleSearch/i.test(read('ai-nour/src/tools/registry.js') + read('ai-nour/src/services/conversation.js') + read('ai-nour/src/config.js')));
check('source production caps are $2 daily and $15 per UTC calendar month', /DAILY_SPEND_CAP_USD_MICROS = "2000000"/.test(read('ai-nour/wrangler.production.toml')) && /MONTHLY_SPEND_CAP_USD_MICROS = "15000000"/.test(read('ai-nour/wrangler.production.toml')) && /textReservationUsdMicros/.test(read('ai-nour/src/config.js')));
check('public voice uses the gateway and production direct-token path fails closed', /VOICE_GATEWAY_ENABLED = "true"/.test(read('ai-nour/wrangler.production.toml')) && /liveEnabled = flags\.live_enabled && \(config\.appEnv !== 'production' \|\| voiceGateway\)/.test(read('ai-nour/src/routes/session.js')) && /config\.appEnv === 'production'[\s\S]*?Direct voice tokens are disabled/.test(read('ai-nour/src/routes/session.js')));
check('voice concurrency leases and release endpoint', fs.existsSync(path.join(root, 'ai-nour/migrations/0008_live_session_leases.sql')) && read('ai-nour/src/routes/session.js').includes("'/api/live/end'") && read('ai-nour/src/services/conversation.js').includes('acquireLiveSessionLease'));
check('conservative Flash-Lite text rates', /TEXT_INPUT_USD_PER_MILLION = "0.30"/.test(read('ai-nour/wrangler.production.toml')) && /TEXT_OUTPUT_USD_PER_MILLION = "2.50"/.test(read('ai-nour/wrangler.production.toml')));
check('ten-minute production default', /LIVE_SESSION_SECONDS = "600"/.test(read('ai-nour/wrangler.production.toml')) && /MAX_LIVE_SESSION_SECONDS = "600"/.test(read('ai-nour/wrangler.production.toml')));

for (const file of ['dist/privacy/index.html', 'dist/terms/index.html', 'dist/_redirects']) {
  check(`dist: ${file}`, fs.existsSync(path.join(root, file)));
}
if (fs.existsSync(path.join(root, 'dist/_redirects'))) {
  const redirects = read('dist/_redirects');
  check('dist: privacy redirect', redirects.includes('/privacy'));
  check('dist: terms redirect', redirects.includes('/terms'));
}

console.log(JSON.stringify({ passed: total - failures.length, failed: failures.length, total, failures }, null, 2));
if (failures.length) process.exitCode = 1;
