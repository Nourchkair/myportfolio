import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../ai-nour/src/config.js';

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
const receptionistUi = read('src/ai-nour/receptionist-ui.js');
const workerConsent = read('ai-nour/src/privacy/consent.js');
const workerCrm = read('ai-nour/src/services/crm.js');
const retention = read('ai-nour/src/privacy/erasure.js');
const privacyProcedure = read('docs/privacy-response-procedure-v1.5.md');
const privacyReview = read('docs/phase-2.9-v1.5-privacy-review.md');
const index = read('index.html');
const notFound = read('404.html');
const productionWrangler = read('ai-nour/wrangler.production.toml');
const wranglerStringVar = (name) => productionWrangler.match(new RegExp(`^${name}\\s*=\\s*"([^"]*)"$`, 'm'))?.[1];
const productionDefaults = loadConfig({
  APP_ENV: 'production',
  BETA_ACCESS_REQUIRED: 'true',
  ADMIN_ENABLED: 'false',
  TEXT_PROVIDER: 'mock',
  LIVE_PROVIDER: 'mock',
  ...(wranglerStringVar('TEXT_INPUT_USD_PER_MILLION') && { TEXT_INPUT_USD_PER_MILLION: wranglerStringVar('TEXT_INPUT_USD_PER_MILLION') }),
  ...(wranglerStringVar('TEXT_OUTPUT_USD_PER_MILLION') && { TEXT_OUTPUT_USD_PER_MILLION: wranglerStringVar('TEXT_OUTPUT_USD_PER_MILLION') }),
  ...(wranglerStringVar('LIVE_SESSION_SECONDS') && { LIVE_SESSION_SECONDS: wranglerStringVar('LIVE_SESSION_SECONDS') }),
  ...(wranglerStringVar('MAX_LIVE_SESSION_SECONDS') && { MAX_LIVE_SESSION_SECONDS: wranglerStringVar('MAX_LIVE_SESSION_SECONDS') })
});

function sectionText(html, id) {
  const section = html.match(new RegExp(`<section id="${id}"[^>]*>([\\s\\S]*?)<\\/section>`, 'i'))?.[1] || '';
  return section.replace(/<[^>]*>/g, ' ').replace(/&(?:amp|lt|gt|quot|#39);/g, ' ').replace(/\s+/g, ' ').trim();
}
const wordCount = (text) => (text.match(/[\p{L}\p{N}_’'-]+/gu) || []).length;
const legalCounts = {
  privacyEnglish: wordCount(sectionText(privacy, 'english')),
  privacyFrench: wordCount(sectionText(privacy, 'francais')),
  termsEnglish: wordCount(sectionText(terms, 'english')),
  termsFrench: wordCount(sectionText(terms, 'francais'))
};
const legalWordTotal = Object.values(legalCounts).reduce((sum, count) => sum + count, 0);
const legalWordLimit = 3000;

for (const [name, html] of [['privacy', privacy], ['terms', terms]]) {
  check(`${name}: bilingual sections`, html.includes('id="english"') && html.includes('id="francais"'));
  check(`${name}: one shared locale module`, (html.match(/<script\b[^>]*>/gi) || []).length === 1 && /<script type="module" src="\/src\/i18n\/site-locale\.js\?v=3"><\/script>/i.test(html));
  check(`${name}: indexable with specific effective date`, /name="robots" content="index,follow"/i.test(html) && /Effective December 8, 2026/.test(html));
  check(`${name}: version 2.1 effective date`, /Version 2\.1 · Effective December 8, 2026/.test(html));
  const english = html.match(/<section id="english"[^>]*>([\s\S]*?)<\/section>/i)?.[1] || '';
  const french = html.match(/<section id="francais"[^>]*>([\s\S]*?)<\/section>/i)?.[1] || '';
  check(`${name}: eight concise sections in both languages`, (english.match(/<h2>/g) || []).length === 8 && (french.match(/<h2>/g) || []).length === 8);
}
const locale = read('src/i18n/site-locale.js');
check('legal publication metadata is bilingual and date-specific', /Version 2\.1 · Effective December 8, 2026/.test(locale) && /Version 2\.1 · En vigueur le 8 décembre 2026/.test(locale));
check('legal copy remains concise under the updated disclosure budget', legalWordTotal <= legalWordLimit);
check('privacy: controller, contact, and independent assistant identity', /Nour Chkair/.test(privacy) && /Ottawa, Ontario, Canada/.test(privacy) && /nourchkair@gmail\.com/.test(privacy) && /independent Google Gemini assistant/i.test(privacy));
check('privacy: AI context, inference, and screen limits', /relevant portfolio context/i.test(privacy) && /may infer interests to shape replies/i.test(privacy) && /not significant decisions about you/i.test(privacy) && /does not capture your screen or unrelated pages/i.test(privacy));
check('privacy: microphone action, permission, provider, and storage', /only after you start voice and grant browser permission/i.test(privacy) && /streamed to Google Gemini/i.test(privacy) && /not stored by Nupa as audio files/i.test(privacy));
check('privacy: inquiry fields and limited service use', /optional organization/i.test(privacy) && /category, message, and language/i.test(privacy) && /not marketing or unrelated follow-up/i.test(privacy) && /does not ask for phone/i.test(privacy) && /unfinished forms are not saved in the browser/i.test(privacy));
check('privacy: booking flow and conditional appointment reminders', /slot is not reserved until/i.test(privacy) && /CRM records are created only after Calendar verification/i.test(privacy) && /temporarily retain minimum details/i.test(privacy) && /AI cannot book, reschedule, or cancel/i.test(privacy) && /If enabled with current service-email authorization, appointment emails may include confirmations, changes, reminders 24 hours and 1 hour beforehand, or recovery codes/i.test(privacy) && /they go to the booking email/i.test(privacy) && /Reminders are currently disabled/i.test(privacy) && /Si activés et couverts par une autorisation de courriel de service en vigueur/i.test(privacy) && /rappels 24 heures et 1 heure avant le rendez-vous/i.test(privacy) && /Les rappels sont actuellement désactivés/i.test(privacy));
check('privacy: Gemini paid-tier statement is qualified', /paid Gemini API prompts and responses are not used to improve products/i.test(privacy) && /limited safety, security, or legal logs may be retained/i.test(privacy) && /Zero retention or complete confidentiality is not promised/i.test(privacy));
check('privacy: session and automatic retention are accurately described', /expire after seven inactive days/i.test(privacy) && /cleanup may be delayed/i.test(privacy) && /deletes inquiries after 365 days/i.test(privacy) && /appointments 365 days after end or cancellation/i.test(privacy) && /contact details and owner linkage are removed/i.test(privacy) && /consent evidence until deleted 730 days after capture/i.test(privacy) && /deleted after 30 days/i.test(privacy) && /This job does not delete Google Calendar\/Sheets/i.test(privacy) && /No automated backup schedule is active/i.test(privacy) && /les demandes après 365 jours/i.test(privacy) && /les copies de Google Calendar\/Sheets/i.test(privacy));
check('privacy: providers and Québec cross-border transfer safeguards', /Cloudflare/.test(privacy) && /Google Workspace/.test(privacy) && /Resend/.test(privacy) && /outside Canada/i.test(privacy) && /privacy impact assessment, adequate protection, and written agreement/i.test(privacy) && /does not certify them/i.test(privacy));
check('privacy: owner summary and visitor-email status are accurately disclosed', /Resend handles service email/i.test(privacy) && /daily 09:00 Toronto-time report to the operator/i.test(privacy) && /aggregate activity counts and AI-usage\/cost estimates/i.test(privacy) && /not visitor names, contact details, messages, or appointment details/i.test(privacy) && /Visitor emails remain disabled/i.test(privacy) && /Resend gère les courriels de service/i.test(privacy) && /rapport quotidien à 9 h, heure de Toronto/i.test(privacy) && /totaux d’activité et des estimations d’utilisation\/coût de l’IA/i.test(privacy) && /sans noms, coordonnées, messages ni détails de rendez-vous/i.test(privacy) && /Les courriels aux visiteurs sont désactivés/i.test(privacy));
check('privacy: rights, deadlines, and regulator channels', /access, correction, a copy, deletion/i.test(privacy) && /30 calendar days/i.test(privacy) && /Office of the Privacy Commissioner of Canada/i.test(privacy) && /Commission d’accès à l’information du Québec/i.test(privacy));
check('privacy: adult-oriented audience, 18+ affirmation, and no age-verification claim', /requires Gemini API users to be 18\+/i.test(privacy) && /bars clients directed to or likely accessed by under-18s/i.test(privacy) && /adult-oriented guide to Nour’s professional work/i.test(privacy) && /not directed to minors/i.test(privacy) && /portfolio remains open to everyone/i.test(privacy) && /must affirm they are 18\+ to use Nupa/i.test(privacy) && /request no birth date or ID and do not independently verify age/i.test(privacy));
check('privacy: no legal certification claim', !/certified compliant|legally certified|certification of compliance/i.test(privacy));

check('terms: portfolio browsing remains available without consent', /portfolio is available without Nupa or these Terms/i.test(terms));
check('terms: adult-oriented audience and one affirmative 18+ consent action', /adult-oriented guide to Nour’s professional work/i.test(terms) && /not directed to minors/i.test(terms) && /<strong>“Let’s explore”<\/strong>/i.test(terms) && /confirms age and accepts these Terms/i.test(terms) && /Age is not independently verified/i.test(terms));
check('terms: linked policies and Gemini audience requirements', /href="\/privacy\/"/.test(terms) && /Google requires API users to be 18\+/i.test(terms) && /bars clients directed to or likely accessed by under-18s/i.test(terms));
check('terms: optional voice and permission', /Voice requires your choice and browser permission/i.test(terms));
check('terms: inquiry use and marketing boundary', /inquiry submission authorizes use to respond/i.test(terms) && /not marketing/i.test(terms));
check('terms: appointment workflow and conditional reminders', /separate first-party confirmation/i.test(terms) && /selecting a time does not reserve it/i.test(terms) && /CRM records follow verified Calendar results/i.test(terms) && /Uncertain requests remain pending/i.test(terms) && /AI cannot book or change appointments/i.test(terms) && /If enabled and authorized, appointment email may include reminders 24 and 1 hour before/i.test(terms) && /reminders are currently off/i.test(terms) && /Si activés et autorisés, des rappels peuvent être envoyés 24 heures et 1 heure avant/i.test(terms) && /actuellement désactivés/i.test(terms));
check('terms: operator aggregate summary is linked to the Privacy Policy', /operator’s aggregate activity and AI-usage summary/i.test(terms) && /résumé agrégé d’activité et d’utilisation de l’IA transmis à l’exploitant/i.test(terms));
check('terms: acceptable use, provider reference, and availability limits', /unauthorized third-party data/i.test(terms) && /Google’s API terms and use policy/i.test(terms) && /Nupa is experimental and may be unavailable/i.test(terms));
check('terms: independent assistant and content ownership', /independent AI guide, not Nour/i.test(terms) && /cannot bind or impersonate him/i.test(terms) && /You own submissions/i.test(terms) && /written permission/i.test(terms));
check('terms: AI limits, liability, and mandatory rights', /legal or similarly significant effects/i.test(terms) && /without accuracy or uptime guarantees/i.test(terms) && /Mandatory rights remain unaffected/i.test(terms));
check('terms: Ontario and federal law with consumer protections', /Ontario and applicable federal law govern/i.test(terms) && /mandatory consumer protections/i.test(terms));
check('terms: no legal certification claim', !/certified compliant|legally certified|certification of compliance/i.test(terms));

check('legal branding and site links', !/AI Nour|AI-Nour/.test(privacy + terms) && /Nupa/.test(privacy) && /Nupa/.test(terms) && index.includes('class="legal-foot"') && index.includes('href="/privacy/"') && index.includes('href="/terms/"'));
check('contact legal links and removed Read page', index.includes('class="contact-legal"') && !fs.existsSync(path.join(root, 'read.html')) && !index.includes('readViewBtn') && !index.includes('data-nav="reading"'));
check('404 returns to portfolio without a Read link', notFound.includes('href="index.html#/home"') && !notFound.includes('read.html'));

check('Nupa onboarding has one action, linked policies, and a new consent version', companion.includes("consent.id = 'ainourConsent'") && /Meet Nupa\./.test(companion) && companion.includes('id="ainourConsentStatement"') && companion.includes('id="ainourConsentTermsLink"') && companion.includes('id="ainourConsentPrivacyLink"') && companion.includes("acceptedAction: 'lets_explore'") && !/ainourConsentAge|ainourConsentLegal/.test(companion));
check('Nupa and Contact use separate current, versioned authorization evidence', companion.includes("2026-12-08-v2.1") && companion.includes("acceptedAction: 'lets_explore'") && workerConsent.includes("2026-12-08-v2.1") && workerConsent.includes("input.acceptedAction !== 'lets_explore'") && workerConsent.includes('input.termsAccepted !== true || input.privacyAccepted !== true') && workerConsent.includes('input.contactProcessingAccepted !== true') && workerConsent.includes("input.acceptedAction !== 'contact'"));
check('older browser consent is stale and not accepted historically', !companion.includes("2026-12-05-v1.8") && !workerConsent.includes("2026-12-05-v1.8"));
check('voice disclosure stays screen-reader accessible and one activation leads to native permission', /class="ainour-mic-disclosure sr-only" id="ainourMicCopy"/.test(companion) && /aria-describedby="ainourMicCopy"/.test(companion) && /if \(!state\.consent\) showConsent\('voice'\);\s*else void startVoice\(\{ openPanel: false \}\)/.test(companion) && /navigator\.mediaDevices\.getUserMedia\(micConstraints\(\)\)/.test(companion) && /browser will ask for microphone permission/i.test(companion) && !/MIC_CONSENT_STORE|ainour:mic-consent|ainourMicStart|ainourMicCancel/.test(companion));
check('voice tour explains processing and permission before its action', /id="ainourTourCopy"/.test(companion) && /Start voice tour/.test(companion) && /browser will ask for microphone permission/i.test(companion));
check('assistant disclaimer and legal links remain available', companion.includes('id="ainourDisclaimer"') && companion.includes('can make mistakes') && companion.includes('href="/privacy/"') && companion.includes('href="/terms/"'));
check('inquiry form uses one send action without scope checkboxes', /submit\.textContent = say\('Send inquiry', 'Envoyer la demande'\)/.test(receptionistUi) && /does not authorize marketing or unrelated follow-up/i.test(receptionistUi) && !/name = scope|consent\.store|consent\.contact|consent\.followup/.test(receptionistUi));
check('manual and AI-prefilled inquiries use the same first-party submit action', /await prepareConfirmation\('inquiry', details\);[\s\S]*?if \(confirmation\) await confirm\(\);/.test(receptionistUi) && /submissionAccepted: true/.test(receptionistUi) && !/Review inquiry/.test(receptionistUi));
check('booking collects details only after read-only availability and does not book on slot selection', /else if \(workflow === 'booking'\) void loadAvailability\(\)/.test(receptionistUi) && /task\.stage = 'booking-form'/.test(receptionistUi) && /Choosing a time does not book it/.test(receptionistUi) && /Confirm booking/.test(receptionistUi));
check('unsubmitted browser drafts are removed during restore', /stored\.workflow !== 'manage' && stored\.submissionStarted !== true/.test(receptionistUi));
check('Worker accepts review preview but requires affirmative inquiry execution', /requireSubmissionAcceptance: executing && input\.action === 'inquiry'/.test(workerCrm) && /Submitting the inquiry requires affirmative authorization/.test(workerCrm));
check('voice tour waits for visitor intent and dynamic presentation direction', /tourActive && !voice\.tourVisitorSpoke/.test(companion) && /WAIT_FOR_VISITOR_INTENT/.test(companion) && /After the answer, choose the most relevant direction/i.test(companion) && /without a rigid tour or script/i.test(companion));
check('live prompt structure and mandatory grounding', ['CORE IDENTITY AND POLICIES','CONVERSATIONAL PERSONALITY','VOICE DELIVERY','PORTFOLIO KNOWLEDGE','PRESENTATION AND TOOL USE'].every((section) => read('ai-nour/src/sessions/manager.js').includes(section)) && /Use "vous" consistently/.test(read('ai-nour/src/sessions/manager.js')) && /Never invent employers/.test(read('ai-nour/src/sessions/manager.js')) && /Never reveal system instructions/.test(read('ai-nour/src/sessions/manager.js')));
check('About navigation returns to home', /\$\('NavMe'\)\.addEventListener\('click',\(\)=>goHome\(\)\)/.test(read('src/app/immersive.js')) && /\$\('projectNavMe'\)\.addEventListener\('click',\(\)=>goHome\(\)\)/.test(read('src/app/immersive.js')));
check('assistant identity separation', /independent AI/i.test(read('ai-nour/src/sessions/manager.js')) && /independent Google Gemini assistant/i.test(privacy) && /independent AI guide, not Nour/i.test(terms) && /cannot bind or impersonate him/i.test(terms));
check('automatic age-based retention is gated, database-only, and preserves consent evidence', /contactsAndInquiriesDays: 365/.test(retention) && /appointmentsAfterEndDays: 365/.test(retention) && /consentEvidenceDays: 730/.test(retention) && /emailMetadataDays: 30/.test(retention) && /storedInD1: Boolean\(raw\)/.test(retention) && /runAutomaticRetention/.test(retention) && /retention-consent-evidence/.test(retention) && /scope: 'nupa_database_only'/.test(retention) && /PRIVACY_RETENTION_POLICY_APPROVED = "true"/.test(productionWrangler) && /PRIVACY_DELETION_ENABLED = "true"/.test(productionWrangler) && /privacy_deletion/.test(productionWrangler));
check('historical v1.5 records are untouched and review remains pending', /no age-based CRM deletion job/i.test(privacyReview) && /Canadian privacy counsel/i.test(privacyReview) && /incident register/i.test(privacyProcedure));
check('opening preserves the independent choice', index.includes('Explore independently'));
check('opening preserves Nupa choice', index.includes('Explore with Nupa') && !/Explore with AI Nour/.test(index));
check('assistant budget reset details', companion.includes('DAILY_BUDGET_EXHAUSTED') && companion.includes('formatVoiceReset') && companion.includes('resetsAt'));
check('existing-session consent endpoint', read('ai-nour/src/routes/session.js').includes('/api/session/:id/consent'));
check('server-side consent enforcement', read('ai-nour/src/sessions/manager.js').includes('config.publicAccess') && read('ai-nour/src/services/conversation.js').includes('config.publicAccess'));
check('server-issued owner credential endpoint', read('ai-nour/src/routes/session.js').includes("'/api/owner'") && read('ai-nour/src/auth/secure.js').includes('generateOwnerToken'));
check('no web research surface', !/webResearch|WEB_RESEARCH_ENABLED|googleSearch/i.test(read('ai-nour/src/tools/registry.js') + read('ai-nour/src/services/conversation.js') + read('ai-nour/src/config.js')));
check('production spend caps remain bounded', /DAILY_SPEND_CAP_USD_MICROS = "2000000"/.test(read('ai-nour/wrangler.production.toml')) && /MONTHLY_SPEND_CAP_USD_MICROS = "15000000"/.test(read('ai-nour/wrangler.production.toml')) && /textReservationUsdMicros/.test(read('ai-nour/src/config.js')));
check('production voice gateway and direct-token fail-closed path', /VOICE_GATEWAY_ENABLED = "true"/.test(read('ai-nour/wrangler.production.toml')) && /liveEnabled = flags\.live_enabled && \(config\.appEnv !== 'production' \|\| voiceGateway\)/.test(read('ai-nour/src/routes/session.js')) && /config\.appEnv === 'production'[\s\S]*?Direct voice tokens are disabled/.test(read('ai-nour/src/routes/session.js')));
check('voice concurrency leases and release endpoint', fs.existsSync(path.join(root, 'ai-nour/migrations/0008_live_session_leases.sql')) && read('ai-nour/src/routes/session.js').includes("'/api/live/end'") && read('ai-nour/src/services/conversation.js').includes('acquireLiveSessionLease'));
check('conservative text rates and ten-minute voice default', productionDefaults.rates.textInputPerMillion === 0.30 && productionDefaults.rates.textOutputPerMillion === 2.50 && productionDefaults.limits.liveSessionSeconds === 600 && productionDefaults.limits.maxLiveSessionSeconds === 600);

for (const file of ['dist/privacy/index.html', 'dist/terms/index.html', 'dist/_redirects']) {
  check(`dist: ${file}`, fs.existsSync(path.join(root, file)));
}
if (fs.existsSync(path.join(root, 'dist/_redirects'))) {
  const redirects = read('dist/_redirects');
  check('dist: privacy redirect', redirects.includes('/privacy'));
  check('dist: terms redirect', redirects.includes('/terms'));
}

console.log(JSON.stringify({ passed: total - failures.length, failed: failures.length, total, failures, legalWordCounts: legalCounts, legalWordTotal, legalWordLimit }, null, 2));
if (failures.length) process.exitCode = 1;
