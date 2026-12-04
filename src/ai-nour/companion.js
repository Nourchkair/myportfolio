import { PROJECT_BY_ID } from '../data/projects.js?v=2';
import { PROFESSIONAL_CHAPTERS } from '../data/journey.js?v=2';
import { buildContextDelta } from './context-delta.js?v=1';
import {
  CHAT_NOTICE_MS,
  availabilityLabel,
  chatErrorStatus,
  resolveConversationLocale
} from './chat-feedback.js?v=2';
import { isPrepaymentDepleted, isQuotaCloseReason } from './live-errors.js?v=1';
import { resolveApiBase } from './api-destination.js?v=1';
import { classifyTokenPressure, pruneUsageSamples, rollingInputTokens, tokenLimitsFromResponse } from './token-monitor.js?v=2';
import { SpeechGate } from './speech-gate.js?v=1';
import { boundedVoiceOperation, transientVoiceFailure, VOICE_TIMEOUTS } from './voice-lifecycle.js?v=1';
import { narrationSegment, navigationSegment, stepSelection } from './narration-segments.js?v=2';
import { ResponseFence } from './response-fence.js?v=1';
import { readChatStream } from './chat-stream.js?v=1';
import { planPortfolioEvidence } from './visual-evidence.js?v=2';
import { createReceptionistController } from './receptionist-ui.js?v=1';
import { isReceptionistDismissal } from './receptionist-ux.js?v=1';
import { createPortfolioPresentation, portfolioStepPrompt } from './portfolio-presentation.js?v=1';

const params = new URLSearchParams(location.search);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const DEV = params.get('ainour') === 'dev' && LOCAL;
const DEVICE_TEST = params.get('ainour-device-test') === '1';
const PUBLIC_ACCESS = !LOCAL;
const API_BASE = resolveApiBase({
  search: location.search,
  local: LOCAL,
  deviceTest: DEVICE_TEST,
  currentOrigin: location.origin,
  defaultBase: LOCAL ? 'http://127.0.0.1:8789' : 'https://api.nourchkair.com'
});
const CHAPTER_BY_ID = Object.fromEntries(PROFESSIONAL_CHAPTERS.map((chapter) => [chapter.id, chapter]));
const STORE = { key: 'ainour:key', owner: 'ainour:owner', session: 'ainour:session', locale: 'ainour:locale' };
const CONSENT_VERSION = '2026-12-04-v1.5';
const CONSENT_STORE = 'ainour:consent';
const MIC_CONSENT_STORE = 'ainour:mic-consent';
const OWNER_SOURCE_STORE = 'ainour:owner-source';
const AUDIO_WORKLET_VERSION = '1';
const MIC_TARGET_RATE = 16000;
const PLAYBACK_MIN_LEAD = 0.06;
const PLAYBACK_MAX_LEAD = 0.25;
const PLAYBACK_LEAD_STEP = 0.04;
const AUTO_QUERY_TOOLS = new Set(['getProjectStep','getProjectDossier','searchPortfolio','getCurrentView','getVisibleElements','getElementDetails']);
const LIVE_RECEPTIONIST_TOOLS = new Set([
  'offerInquiryWorkflow', 'offerBookingWorkflow', 'offerAppointmentManagement',
  'offerAppointmentRecoveryWorkflow', 'dismissReceptionistWorkflow',
  'lookupMeetingAvailability', 'selectMeetingSlot', 'listMyAppointments'
]);
const RECEPTIONIST_ACTION_TYPES = new Set([
  'receptionistFlow', 'receptionistAvailability', 'receptionistSlotSelection', 'receptionistDismiss'
]);

function readConsent() {
  try {
    const value = JSON.parse(localStorage.getItem(CONSENT_STORE) || 'null');
    if (value?.version === CONSENT_VERSION && value.age18 === true && value.terms === true && value.privacy === true) return value;
  } catch {}
  return null;
}

const state = {
  key: sessionStorage.getItem(STORE.key) || '',
  owner: localStorage.getItem(STORE.owner) || '',
  ownerReady: localStorage.getItem(OWNER_SOURCE_STORE) === 'server' && Boolean(localStorage.getItem(STORE.owner)),
  sessionId: localStorage.getItem(STORE.session) || null,
  locale: localStorage.getItem('nour-os-locale') || localStorage.getItem(STORE.locale) || 'en',
  conversationLocale: null,
  messages: [],
  notice: null,
  meta: null,
  busy: false,
  submitting: false,
  resetting: false,
  conversation: 'minimized',
  unread: false,
  ready: false,
  mounted: false,
  voice: 'idle',
  presentation: { active: false, projectId: null, nodeId: null, paused: false, stepIndex: 0, totalSteps: 0, label: '' },
  consent: readConsent(),
  sessionConsentRequired: false,
  exploreRequested: false,
  exploreIntroStarted: false,
  consentIntent: 'panel',
  aiPausedUntil: 0,
  aiPauseError: null,
  initError: null,
  micConsentResolver: null,
  voiceError: ''
};
document.documentElement.dataset.ainourLocale = state.locale;

const interfaceContext = {
  selection: null,
  hover: null,
  focus: null,
  click: null,
  scroll: null,
  activeScrollContainer: null,
  recent: [],
  revision: 0,
  route: ''
};
let selectionTimer = null;
let hoverTimer = null;
let scrollTimer = null;
let scrollTarget = null;
let completedTap = null;
const pointerGestures = new Map();
let lastDockGeometry = '';
let chatNoticeTimer = null;
let availabilityTimer = null;

function bumpInterfaceRevision() {
  interfaceContext.revision += 1;
}



const voice = {
  active: false,
  starting: false,
  generation: 0,
  stopping: false,
  startedAt: 0,
  startPhase: '',
  endReason: null,
  socketCloseCode: null,
  socketCloseReason: '',
  socketOpen: false,
  outputObserved: false,
  lastContextDiagnosticAt: 0,
  lastSelectionDiagnosticAt: 0,
  recoveryTimer: null,
  recoveryBlockedUntil: 0,
  session: null,
  mic: null,
  inputContext: null,
  outputContext: null,
  processor: null,
  micNode: null,
  micFilters: [],
  silentGain: null,
  micSource: null,
  analyser: null,
  orbFrame: null,
  orbLevel: 0,
  sources: [],
  nextPlayTime: 0,
  playbackStarted: false,
  playbackLead: PLAYBACK_MIN_LEAD,
  playbackUnderruns: 0,
  chunksSinceUnderrun: 0,
  playbackStartedAt: 0,
  playbackChunks: 0,
  playbackCancelled: false,
  lastLevel: 0,
  lastInterruptionAt: 0,
  interruptionSource: '',
  speechGate: null,
  micSettings: null,
  audioStreamEndSent: false,
  wasHidden: false,
  muted: false,
  lastActivityAt: 0,
  lastAudioAt: 0,
  presentationActionPending: false,
  continuationTimer: null,
  continuationCount: 0,
  inactivityTimer: null,
  contextPending: false,
  lastContextRevision: -1,
  lastContextSentAt: 0,
  usageSamples: [],
  lastPromptTotal: 0,
  contextTokens: 0,
  inputTpm: 0,
  peakInputTpm: 0,
  tokenPressure: 'normal',
  tokenLimits: { tierTpm: 150000, softLimit: 100000, hardLimit: 125000 },
  lastTokenDiagnosticAt: 0,
  autoPresentation: false,
  autoFinalPending: false,
  autoStartedAt: 0,
  openingPhase: 0,
  userSpeechStartedAt: 0,
  userSpeaking: false,
  autonomousTurn: false,
  resumeGraceUntil: 0,
  visitorActivityAt: 0,
  toolQueue: Promise.resolve(),
  narrationNudges: 0,
  narrationSegment: null,
  portfolioTour: null,
  visualTimers: [],
  usage: null,
  lastTotals: { text: 0, audioIn: 0, audioOut: 0, thoughts: 0 },
  userText: '',
  assistantText: '',
  userDraftId: null,
  assistantDraftId: null,
  turnId: null,
  reservationId: null,
  expiryTimer: null
};

let els = {};
let nour = null;
let lastRoute = null;
let aiNavUntil = 0;
let mounted = false;
let receptionistUi = null;
let drag = null;
let liveContextTimer = null;
let lastLiveContext = '';
let expectedAiRoutes = [];
let expectedAiRoutesTimer = null;
let aiActionEpoch = 0;

function randomId(bytes = 24) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((value) => value.toString(16).padStart(2, '0')).join('');
}
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

function resolveApi(path) {
  if (!API_BASE) throw new Error('Device-test mode is fail-closed: use the isolated HTTPS LAN harness without an API override.');
  return `${API_BASE}${path}`;
}

async function api(path, { onDelta, ...options } = {}) {
  let response;
  try {
    response = await fetch(resolveApi(path), {
      ...options,
      headers: {
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        'x-prototype-key': state.key,
        'x-owner-token': state.owner,
        ...(options.headers || {})
      }
    });
  } catch (cause) {
    const error = new Error('network');
    error.code = 'NETWORK_ERROR';
    error.cause = cause;
    throw error;
  }
  if (response.ok && response.headers.get('content-type')?.includes('application/x-ndjson')) return readChatStream(response, onDelta);
  const text = await response.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch {}
  if (response.status === 401) {
    if (PUBLIC_ACCESS) {
      throw new Error(body?.error?.message || 'Session credential refused');
    }
    state.key = '';
    sessionStorage.removeItem(STORE.key);
    showGate(state.locale === 'fr'
      ? 'La clé de bêta privée n’a pas été acceptée, a expiré ou a été révoquée.'
      : 'The private-beta key was not accepted, expired, or was revoked.');
    throw new Error('unauthorized');
  }
  if (!response.ok) {
    const error = new Error(body?.error?.message || `HTTP ${response.status}`);
    error.code = body?.error?.code || null;
    error.status = response.status;
    error.details = body?.error?.details || null;
    throw error;
  }
  return body;
}

function consentPayload() {
  if (!state.consent) return null;
  return {
    age18: true,
    termsAccepted: state.consent.terms === true,
    privacyAccepted: state.consent.privacy === true,
    termsVersion: CONSENT_VERSION,
    privacyVersion: CONSENT_VERSION,
    acceptedAt: state.consent.acceptedAt
  };
}

function saveConsent() {
  if (!els.consentAge?.checked || !els.consentLegal?.checked) return false;
  const consent = {
    version: CONSENT_VERSION,
    age18: true,
    terms: true,
    privacy: true,
    acceptedAt: new Date().toISOString()
  };
  localStorage.setItem(CONSENT_STORE, JSON.stringify(consent));
  state.consent = consent;
  return true;
}

async function ensureOwner() {
  if (state.owner && state.ownerReady) return state.owner;
  const response = await fetch(resolveApi('/api/owner'), {
    method: 'POST',
    headers: {
      ...(state.key ? { 'x-prototype-key': state.key } : {})
    }
  });
  const text = await response.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch {}
  if (!response.ok || !body.ownerToken) {
    const error = new Error(body?.error?.message || `HTTP ${response.status}`);
    error.code = body?.error?.code || 'OWNER_UNAVAILABLE';
    error.status = response.status;
    throw error;
  }
  state.owner = body.ownerToken;
  state.ownerReady = true;
  state.sessionId = null;
  localStorage.removeItem(STORE.session);
  localStorage.setItem(STORE.owner, state.owner);
  localStorage.setItem(OWNER_SOURCE_STORE, 'server');
  return state.owner;
}

function mountCss() {
  if (document.querySelector('link[data-ainour-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./companion.css?v=46', import.meta.url).href;
  link.dataset.ainourCss = '1';
  document.head.appendChild(link);
}

function dockMarkup() {
  return `
    <div class="ainour-dock-row">
      <div class="ainour-voice-controls" id="ainourVoiceControls">
        <div class="ainour-dock-identity">
          <span class="ainour-orb" aria-hidden="true"></span>
          <div><b>Nupa</b><small id="ainourPillLabel" role="status" hidden></small></div>
        </div>
        <button class="ainour-pill-action" type="button" data-ainour="presentation-pause" aria-label="Pause presentation" title="Pause presentation" hidden>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M5.5 4v8M10.5 4v8"/></svg>
        </button>
        <button class="ainour-pill-action" type="button" data-ainour="presentation-resume" aria-label="Resume presentation" title="Resume presentation" hidden>
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 3.8v8.4L12 8z"/></svg>
          <span aria-hidden="true">Paused</span>
        </button>
        <button class="ainour-pill-action" type="button" data-ainour="mode-text" aria-controls="ainourPanel" aria-expanded="false" aria-label="Open conversation" title="Open conversation">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.2h12v8.2H8.8L5.4 16v-2.6H4z"/><path d="M7 8h6M7 10.6h4"/></svg>
        </button>
        <button class="ainour-pill-action ainour-pill-end" type="button" data-ainour="end-live" aria-label="End live session" title="End live session" hidden>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>
          <span aria-hidden="true">End</span>
        </button>
        <p class="ainour-dock-notice" id="ainourDockNotice" role="status" hidden></p>
      </div>
      <div class="ainour-dock-entry" id="ainourDockEntry">${composerMarkup()}</div>
    </div>
  `;
}

function composerMarkup() {
  return `
    <form class="ainour-compose" id="ainourForm">
      <div class="ainour-compose-bar">
        <span class="ainour-status-icon" aria-hidden="true"></span>
        <textarea id="ainourInput" rows="1" maxlength="2000" placeholder="Ask Nupa anything…" aria-label="Message Nupa"></textarea>
        <button class="ainour-compose-btn ainour-pill-mic" type="button" data-ainour="mode-voice" aria-label="Start voice with Nupa" title="Voice">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7.1" y="3.1" width="5.8" height="9.2" rx="2.9"/><path d="M4.8 9.6a5.2 5.2 0 0 0 10.4 0M10 15v2.2M7.8 17.2h4.4"/><path class="ainour-mic-slash" d="M3 3l14 14"/></svg>
        </button>
        <button class="ainour-compose-btn ainour-send" id="ainourSend" type="submit" aria-label="Send message" title="Send" hidden>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 16.5v-13M4.5 9 10 3.5 15.5 9"/><rect x="5" y="5" width="10" height="10" rx="1" hidden/></svg>
        </button>
      </div>
    </form>`;
}

function panelMarkup() {
  return `
    <header class="ainour-head" data-drag-handle>
      <div class="ainour-context-label" tabindex="0" role="group" data-move-handle id="ainourContextLabel" aria-label="Move conversation with arrow keys" title="Drag to move">Viewing <b>portfolio</b></div>
      <div class="ainour-head-actions">
        <button type="button" class="ainour-availability" id="ainourAvailability" hidden></button>
        <button class="ainour-icon" type="button" data-ainour="reset" id="ainourReset" aria-label="New conversation" title="New conversation">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3H3v10h10V9M8 8l1.5-.3L14 3.2 12.8 2 8.3 6.5 8 8Z"/></svg>
        </button>
        <button class="ainour-icon" type="button" data-ainour="minimize" aria-label="Collapse chat" title="Collapse chat">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="M3 8h10"/></svg>
        </button>
      </div>
    </header>
    <div class="ainour-gate" id="ainourGate">
      <p id="ainourGateCopy">Enter your private-beta access key to talk with Nupa. The key is validated by Nupa and stays in this tab; the permanent Gemini key never reaches the browser.</p>
      <form id="ainourGateForm">
        <input id="ainourKey" type="password" autocomplete="off" placeholder="Private-beta access key" aria-label="Private-beta access key" required>
        <button type="submit" id="ainourKeySubmit">Open</button>
      </form>
      <p id="ainourGateError" role="status" aria-live="polite" style="color:rgba(255,180,180,.8);margin:10px 0 0;min-height:1em"></p>
    </div>
    <div class="ainour-body" id="ainourBody" hidden>
      <div class="ainour-thread" id="ainourThread" tabindex="0" aria-label="Conversation messages" aria-live="polite"></div>
      <div class="ainour-receptionist" id="ainourReceptionist" hidden></div>
      <p class="ainour-voice-error" id="ainourVoiceError" role="status" aria-live="polite" hidden></p>
    </div>
    <div class="ainour-resize" data-resize-handle tabindex="0" role="group" aria-label="Resize conversation with arrow keys" title="Drag to resize"></div>
  `;
}

function consentMarkup() {
  return `
    <section class="ainour-consent-modal" role="dialog" aria-modal="true" aria-labelledby="ainourConsentIntro" aria-describedby="ainourConsentPrivacy ainourConsentAccept">
      <div class="ainour-consent-head">
        <p class="ainour-consent-kicker" id="ainourConsentKicker">Nupa · AI portfolio companion</p>
        <button class="ainour-consent-language site-language-toggle" type="button" data-site-language-toggle>FR</button>
      </div>
      <h2 class="ainour-consent-welcome" id="ainourConsentIntro">Meet Nupa.</h2>
      <p class="ainour-consent-lede" id="ainourConsentLede">Your intelligent portfolio companion. Explore, ask questions and discover Nour’s work at your own pace.</p>
      <p class="ainour-consent-disclosure" id="ainourConsentPrivacy">Text and voice are processed by Google Gemini under Google’s paid API terms, which do not use prompts or responses to improve Google’s products. Conversations are kept for up to 7 days after the last activity and can be reviewed by the site administrator for support and security. While you browse, Nupa also receives the current portfolio view and any portfolio text you select as context; it does not capture your screen or other browser content. Keep sensitive, confidential and third-party details out of chat; provide only requested contact details in the first-party inquiry form. Never enter a password, access key or recovery code in chat.</p>
      <div class="ainour-consent-checks" id="ainourConsentAccept">
        <label for="ainourConsentAge"><input id="ainourConsentAge" type="checkbox"> <span id="ainourConsentAgeCopy">I confirm I am 18 or older.</span></label>
        <label for="ainourConsentLegal"><input id="ainourConsentLegal" type="checkbox"> <span id="ainourConsentLegalCopy"><span id="ainourConsentLegalPrefix">I agree to the</span> <a id="ainourConsentTermsLink" href="/terms/" target="_blank" rel="noopener">Terms of Use</a> <span id="ainourConsentLegalJoin">and acknowledge the</span> <a id="ainourConsentPrivacyLink" href="/privacy/" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
      </div>
      <button id="ainourConsentBtn" type="button" aria-describedby="ainourConsentAccept ainourConsentPrivacy" disabled>Let’s explore</button>
      <button id="ainourConsentDismiss" class="ainour-consent-dismiss" type="button">Not now</button>
      <p id="ainourConsentError" role="status" aria-live="polite" class="ainour-form-error"></p>
    </section>
  `;
}

function tourMarkup() {
  return `
    <section class="ainour-consent-modal ainour-tour-modal" role="dialog" aria-modal="true" aria-labelledby="ainourTourTitle" aria-describedby="ainourTourCopy ainourTourLegal">
      <div class="ainour-consent-head">
        <p class="ainour-consent-kicker" id="ainourTourKicker">Voice tour</p>
        <button class="ainour-consent-language site-language-toggle" type="button" data-site-language-toggle>FR</button>
      </div>
      <h2 class="ainour-consent-welcome" id="ainourTourTitle">Explore with Nupa.</h2>
      <p class="ainour-consent-lede" id="ainourTourLede">Let Nupa guide you through Nour’s work in a live, spoken presentation.</p>
      <p class="ainour-consent-disclosure" id="ainourTourCopy">Nupa will use your microphone and stream audio to Google Gemini for real-time processing. Transcripts are kept for up to 7 days after the last activity and can be reviewed by the site administrator for support and security. Nupa also receives the current portfolio view and any portfolio text you select as context; it does not capture your screen or other browser content. Keep sensitive details and credentials out of chat; use only requested fields in the first-party inquiry form.</p>
      <p class="ainour-consent-accept" id="ainourTourLegal">By starting the voice tour, you allow microphone access for this tab. You can stop at any time. <a href="/privacy/" target="_blank" rel="noopener">Privacy Policy</a> · <a href="/terms/" target="_blank" rel="noopener">Terms of Use</a></p>
      <button id="ainourTourStart" type="button" aria-describedby="ainourTourCopy ainourTourLegal">Allow microphone and start</button>
      <button id="ainourTourText" class="ainour-consent-dismiss" type="button">Use text chat instead</button>
      <button id="ainourTourDismiss" class="ainour-consent-dismiss" type="button">Not now</button>
      <p id="ainourTourError" role="status" aria-live="polite" class="ainour-form-error"></p>
    </section>
  `;
}

function micConsentMarkup() {
  return `
    <section class="ainour-consent-modal ainour-mic-modal" id="ainourMicConsent" role="dialog" aria-modal="true" aria-labelledby="ainourMicTitle" aria-describedby="ainourMicCopy">
      <div class="ainour-consent-head">
        <p class="ainour-consent-kicker">Nupa · Voice</p>
      </div>
      <h2 class="ainour-consent-welcome" id="ainourMicTitle">Voice with Nupa.</h2>
      <p class="ainour-consent-disclosure" id="ainourMicCopy">Nupa’s voice uses your microphone and streams audio to Google Gemini for real-time processing. Transcripts are stored for up to 7 days in this service. Keep sensitive details, confidential information and credentials out of chat.</p>
      <div class="ainour-mic-actions">
        <button id="ainourMicAllow" type="button">Allow microphone</button>
        <button id="ainourMicCancel" type="button" class="ainour-secondary">Cancel</button>
      </div>
      <p class="ainour-legal-links"><a href="/privacy/" target="_blank" rel="noopener">Privacy Policy</a> · <a href="/terms/" target="_blank" rel="noopener">Terms of Use</a></p>
    </section>
  `;
}

function mount() {
  if (mounted) return;
  mounted = true;
  mountCss();

  const pill = document.createElement('div');
  pill.className = 'ainour-pill';
  pill.id = 'ainourPill';
  pill.dataset.state = 'idle';
  pill.setAttribute('role', 'complementary');
  pill.setAttribute('aria-label', 'Nupa');
  pill.innerHTML = `<section class="ainour-panel" id="ainourPanel" aria-label="Nupa conversation" hidden>${panelMarkup()}</section>
    ${dockMarkup()}
    <p class="ainour-disclaimer" id="ainourDisclaimer" hidden>Nupa can make mistakes. Keep credentials and sensitive details out of chat; provide only requested contact details in the first-party form. <a href="/privacy/" target="_blank" rel="noopener">Privacy</a> · <a href="/terms/" target="_blank" rel="noopener">Terms</a></p>`;
  document.body.appendChild(pill);

  const exploreButton = document.querySelector('#introChoices [data-explore="ai"]');
  if (exploreButton) exploreButton.hidden = false;

  const panel = pill.querySelector('#ainourPanel');
  const composeBar = pill.querySelector('.ainour-compose-bar');

  const consent = document.createElement('div');
  consent.className = 'ainour-consent-overlay';
  consent.id = 'ainourConsent';
  consent.hidden = true;
  consent.innerHTML = consentMarkup();
  document.body.appendChild(consent);

  const tour = document.createElement('div');
  tour.className = 'ainour-consent-overlay';
  tour.id = 'ainourTour';
  tour.hidden = true;
  tour.innerHTML = tourMarkup();
  document.body.appendChild(tour);

  const micGate = document.createElement('div');
  micGate.className = 'ainour-consent-overlay';
  micGate.id = 'ainourMicGate';
  micGate.hidden = true;
  micGate.innerHTML = micConsentMarkup();
  document.body.appendChild(micGate);

  els = {
    pill,
    voiceControls: pill.querySelector('#ainourVoiceControls'),
    dockRow: pill.querySelector('.ainour-dock-row'),
    composeBar,
    pillText: pill.querySelector('[data-ainour="mode-text"]'),
    pillVoice: pill.querySelector('[data-ainour="mode-voice"]'),
    dockNotice: pill.querySelector('#ainourDockNotice'),
    pillPause: pill.querySelector('[data-ainour="presentation-pause"]'),
    pillResume: pill.querySelector('[data-ainour="presentation-resume"]'),
    pillEnd: pill.querySelector('[data-ainour="end-live"]'),
    pillLabel: pill.querySelector('#ainourPillLabel'),
    statusIcon: pill.querySelector('.ainour-status-icon'),
    panel,
    contextLabel: panel.querySelector('#ainourContextLabel'),
    reset: panel.querySelector('#ainourReset'),
    gate: panel.querySelector('#ainourGate'),
    gateCopy: panel.querySelector('#ainourGateCopy'),
    gateForm: panel.querySelector('#ainourGateForm'),
    gateInput: panel.querySelector('#ainourKey'),
    gateSubmit: panel.querySelector('#ainourKeySubmit'),
    gateError: panel.querySelector('#ainourGateError'),
    consent,
    consentKicker: consent.querySelector('#ainourConsentKicker'),
    consentIntro: consent.querySelector('#ainourConsentIntro'),
    consentLede: consent.querySelector('#ainourConsentLede'),
    consentPrivacy: consent.querySelector('#ainourConsentPrivacy'),
    consentAccept: consent.querySelector('#ainourConsentAccept'),
    consentAge: consent.querySelector('#ainourConsentAge'),
    consentLegal: consent.querySelector('#ainourConsentLegal'),
    consentAgeCopy: consent.querySelector('#ainourConsentAgeCopy'),
    consentLegalPrefix: consent.querySelector('#ainourConsentLegalPrefix'),
    consentLegalJoin: consent.querySelector('#ainourConsentLegalJoin'),
    consentTermsLink: consent.querySelector('#ainourConsentTermsLink'),
    consentPrivacyLink: consent.querySelector('#ainourConsentPrivacyLink'),
    consentBtn: consent.querySelector('#ainourConsentBtn'),
    consentDismiss: consent.querySelector('#ainourConsentDismiss'),
    consentError: consent.querySelector('#ainourConsentError'),
    tour,
    tourKicker: tour.querySelector('#ainourTourKicker'),
    tourTitle: tour.querySelector('#ainourTourTitle'),
    tourLede: tour.querySelector('#ainourTourLede'),
    tourCopy: tour.querySelector('#ainourTourCopy'),
    tourLegal: tour.querySelector('#ainourTourLegal'),
    tourStart: tour.querySelector('#ainourTourStart'),
    tourText: tour.querySelector('#ainourTourText'),
    tourDismiss: tour.querySelector('#ainourTourDismiss'),
    tourError: tour.querySelector('#ainourTourError'),
    micGate,
    micConsent: micGate.querySelector('#ainourMicConsent'),
    micCopy: micGate.querySelector('#ainourMicCopy'),
    micAllow: micGate.querySelector('#ainourMicAllow'),
    micCancel: micGate.querySelector('#ainourMicCancel'),
    voiceError: panel.querySelector('#ainourVoiceError'),
    availability: panel.querySelector('#ainourAvailability'),
    disclaimer: pill.querySelector('#ainourDisclaimer'),
    body: panel.querySelector('#ainourBody'),
    thread: panel.querySelector('#ainourThread'),
    receptionist: panel.querySelector('#ainourReceptionist'),
    form: pill.querySelector('#ainourForm'),
    input: pill.querySelector('#ainourInput'),
    send: pill.querySelector('#ainourSend')
  };
  receptionistUi = createReceptionistController({
    root: els.receptionist,
    api,
    getSessionId: () => state.sessionId,
    getLocale: conversationLocale,
    getMessages: () => state.messages,
    idFactory: () => randomId(16)
  });

  pill.addEventListener('click', (event) => {
    const action = event.target.closest('[data-ainour]')?.dataset.ainour;
    if (action === 'mode-text') {
      if (els.panel.hidden) void openPanel({ focus: false });
      else closePanel();
    } else if (action === 'presentation-pause') {
      void handlePresentationControl('pause');
    } else if (action === 'presentation-resume') {
      void handlePresentationControl('resume');
    } else if (action === 'end-live') {
      void endLiveSession();
    }
  });
  els.pillVoice.addEventListener('click', () => {
    if (voice.active && state.voice !== 'connecting') toggleMicMute();
    else if (!voiceIsActive()) void startVoice();
  });
  els.send.addEventListener('click', (event) => {
    if (!state.chatCancel) return;
    event.preventDefault();
    aiActionEpoch++;
    window.NourOS?.cancelPresentationActions?.();
    state.chatCancel.abort();
  });
  panel.addEventListener('click', (event) => {
    const action = event.target.closest('[data-ainour]')?.dataset.ainour;
    if (!action) return;
    if (action === 'minimize') closePanel();
    else if (action === 'reset') resetSession();
  });
  els.gateForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    state.key = els.gateInput.value.trim();
    if (!state.key) return;
    sessionStorage.setItem(STORE.key, state.key);
    els.gateError.textContent = '';
    await init();
  });
  els.consentDismiss.addEventListener('click', () => {
    state.consentIntent = 'panel';
    state.exploreRequested = false;
    els.consent.hidden = true;
    els.consentError.textContent = '';
    updatePill();
  });
  const syncConsentButton = () => {
    els.consentBtn.disabled = !(els.consentAge.checked && els.consentLegal.checked);
  };
  els.consentAge.addEventListener('change', syncConsentButton);
  els.consentLegal.addEventListener('change', syncConsentButton);
  const switchCompanionLocale = (event) => {
    if (!event.target.closest('[data-site-language-toggle]')) return;
    event.preventDefault();
    event.stopPropagation();
    state.locale = state.locale === 'fr' ? 'en' : 'fr';
    try {
      localStorage.setItem('nour-os-locale', state.locale);
      localStorage.setItem(STORE.locale, state.locale);
    } catch {}
    document.documentElement.lang = state.locale;
    document.documentElement.dataset.siteLocale = state.locale;
    applyLocale();
  };
  els.consent.addEventListener('click', switchCompanionLocale);
  els.tour.addEventListener('click', switchCompanionLocale);
  els.consentBtn.addEventListener('click', async () => {
    if (!els.consentAge.checked || !els.consentLegal.checked) return;
    const intent = state.consentIntent;
    state.consentIntent = 'panel';
    els.consentError.textContent = '';
    if (!saveConsent()) return;
    els.consent.hidden = true;
    if (state.sessionId && state.sessionConsentRequired) {
      try {
        await api(`/api/session/${encodeURIComponent(state.sessionId)}/consent`, {
          method: 'POST',
          body: JSON.stringify({ consent: consentPayload() })
        });
        state.sessionConsentRequired = false;
      } catch {
        state.sessionConsentRequired = false;
        state.sessionId = null;
        localStorage.removeItem(STORE.session);
      }
    }
    if (intent === 'explore') await prepareExploreTour();
    else if (intent === 'voice') await startVoice({ openPanel: false });
    else if (intent === 'message') await submitDraft();
    else await openPanel();
  });
  els.tourStart.addEventListener('click', () => { void startVoiceTour(); });
  els.tourText.addEventListener('click', () => {
    hideTourPanel();
    void openPanel();
  });
  els.tourDismiss.addEventListener('click', () => {
    hideTourPanel();
    state.exploreRequested = false;
    state.unread = true;
    updatePill();
  });
  els.micAllow.addEventListener('click', () => resolveMicConsent(true));
  els.micCancel.addEventListener('click', () => resolveMicConsent(false));
  window.addEventListener('ainour:explore', openExplore);
  window.addEventListener('ainour:independent', () => {
    state.exploreRequested = false;
    if (!els.panel.hidden) closePanel();
  });
  els.form.addEventListener('submit', submitDraft);
  els.availability.addEventListener('click', () => showChatNotice(friendlyAiMessage(chatAvailabilityError())));
  els.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      els.form.requestSubmit();
    }
  });
  els.input.addEventListener('input', () => {
    resizeComposer();
    updatePill();
  });
  pill.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault();
      event.stopPropagation();
      closePanel();
    }
  });
  const refreshDockGeometry = () => {
    const sheet = String(isPhoneSheetViewport());
    if (pill.dataset.sheet !== sheet) {
      if (sheet === 'true') {
        delete pill.dataset.positioned;
        pill.style.removeProperty('left');
        pill.style.removeProperty('top');
      }
      updatePill();
    }
    clampPanel();
    updateDockReserve();
  };
  window.addEventListener('resize', refreshDockGeometry, { passive: true });
  window.addEventListener('orientationchange', refreshDockGeometry, { passive: true });
  window.visualViewport?.addEventListener('resize', refreshDockGeometry, { passive: true });
  window.visualViewport?.addEventListener('scroll', refreshDockGeometry, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(refreshDockGeometry).observe(pill);
  new MutationObserver(updateDockReserve).observe(document.body, {
    attributes: true,
    attributeFilter: ['class']
  });
  initPanelGeometry();

  applyLocale();
  updateContext();
  updatePill();
  if (!PUBLIC_ACCESS) {
    if (state.key) init();
    else showGate();
  }

  if (DEV) {
    window.AINourPrototype = {
      open: () => openPanel(),
      close: closePanel,
      expand: () => openPanel(),
      compact: closePanel,
      minimize: closePanel,
      collapse: closePanel,
      voiceView: () => openPanel(),
      startVoice,
      stopVoice,
      runActions: (actions) => runActions(actions),
      setVoiceState: (value) => setState(value),
      demoVoice: (userText, assistantText) => {
        openPanel();
        voice.active = true;
        voice.userText = userText || '';
        voice.assistantText = assistantText || '';
        appendVoiceTranscript('user', voice.userText);
        appendVoiceTranscript('assistant', voice.assistantText);
        setState('speaking');
      },
      state
    };
  }
}

function clampPanel() {
  const { panel, pill } = els;
  if (panel.hidden || !pill.style.left || isPhoneSheetViewport()) return;
  placePanel(pill.offsetLeft, pill.offsetTop);
}

function isPhoneSheetViewport() {
  return matchMedia('(max-width: 760px), (max-width: 1000px) and (max-height: 500px)').matches;
}

function updatePanelInteractionMode() {
  if (!els?.contextLabel) return;
  const sheet = isPhoneSheetViewport();
  const fr = state.locale === 'fr';
  const resize = els.panel.querySelector('[data-resize-handle]');
  els.contextLabel.tabIndex = sheet ? -1 : 0;
  els.contextLabel.setAttribute('role', sheet ? 'status' : 'group');
  els.contextLabel.setAttribute('aria-label', sheet
    ? (fr ? 'Contexte actuel de la conversation' : 'Current conversation context')
    : (fr ? 'Déplacer la conversation avec les flèches' : 'Move conversation with arrow keys'));
  els.contextLabel.title = sheet ? '' : (fr ? 'Glisser pour déplacer' : 'Drag to move');
  if (resize) {
    resize.hidden = sheet;
    resize.tabIndex = sheet ? -1 : 0;
  }
}

function placePanel(left, top) {
  const { pill } = els;
  if (isPhoneSheetViewport()) return;
  const maxLeft = window.innerWidth - pill.offsetWidth - 12;
  const maxTop = window.innerHeight - pill.offsetHeight - 12;
  pill.dataset.positioned = 'true';
  pill.style.left = `${Math.max(12, Math.min(left, maxLeft))}px`;
  pill.style.top = `${Math.max(12, Math.min(top, maxTop))}px`;
}

function initPanelGeometry() {
  const { panel, pill } = els;
  const move = panel.querySelector('[data-drag-handle]');
  const resize = panel.querySelector('[data-resize-handle]');
  const geometry = () => ({
    left: pill.offsetLeft, top: pill.offsetTop,
    width: pill.offsetWidth, height: pill.offsetHeight
  });
  const change = (handle, start, dx, dy) => {
    if (handle === resize) {
      pill.style.setProperty('--panel-width', `${Math.max(400, Math.min(start.width + dx, 720))}px`);
      pill.style.setProperty('--panel-height', `${Math.max(260, Math.min(start.height + dy, 640))}px`);
    }
    placePanel(start.left + (handle === move ? dx : 0), start.top + (handle === move ? dy : 0));
  };
  for (const handle of [move, resize]) {
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('button') || isPhoneSheetViewport()) return;
      drag = { ...geometry(), x: event.clientX, y: event.clientY, pointerId: event.pointerId };
      dockAnimation?.cancel();
      pill.classList.add('is-dragging');
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    handle.addEventListener('pointermove', (event) => {
      if (drag?.pointerId !== event.pointerId) return;
      change(handle, drag, event.clientX - drag.x, event.clientY - drag.y);
    });
    handle.addEventListener('lostpointercapture', () => {
      drag = null;
      pill.classList.remove('is-dragging');
    });
    handle.addEventListener('keydown', (event) => {
      if (event.target.closest('button') || isPhoneSheetViewport()) return;
      const delta = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[event.key];
      if (!delta) return;
      event.preventDefault();
      event.stopPropagation();
      change(handle, geometry(), ...delta);
    });
  }
}

function voiceIsActive() {
  return voice.active || voice.starting;
}

function resizeComposer() {
  els.input.style.height = 'auto';
  els.input.style.height = `${Math.min(els.input.scrollHeight, 90)}px`;
}

const DOCK_RESERVE_VIEWPORTS = '(pointer: coarse), (max-width: 760px), (max-width: 1000px) and (max-height: 500px)';

function updateDockReserve() {
  if (!els?.pill) return;
  const root = document.documentElement;
  const pill = els.pill;
  const style = getComputedStyle(pill);
  if (!matchMedia(DOCK_RESERVE_VIEWPORTS).matches || style.visibility !== 'visible' ||
      !document.body.classList.contains('ready')) {
    root.style.removeProperty('--ainour-dock-reserve');
    return;
  }
  const rect = pill.getBoundingClientRect();
  const safeAreaAndOffset = Math.max(0, window.innerHeight - rect.bottom);
  const breathingRoom = 16;
  root.style.setProperty('--ainour-dock-reserve', `${Math.ceil(rect.height + safeAreaAndOffset + breathingRoom)}px`);
  const geometry = [rect.left, rect.top, rect.width, rect.height].map((value) => Math.round(value)).join(':');
  if (geometry !== lastDockGeometry) {
    lastDockGeometry = geometry;
    window.dispatchEvent(new Event('ainour:dockgeometry'));
  }
}

function updatePill() {
  if (!els.pill) return;
  const fr = state.locale === 'fr';
  const active = voiceIsActive();
  const expanded = !els.panel.hidden;
  const muted = active && voice.muted;
  const typing = Boolean(els.input.value.trim());
  const exhausted = voiceAllowanceExhausted();
  const phase = active && state.voice !== 'connecting'
    ? (voice.sources.length && !voice.userSpeaking ? 'speaking' : voice.awaitingReply ? 'processing' : 'listening')
    : state.voice;
  const notice = !expanded && (state.notice?.message || (!exhausted && state.voiceError)) || '';
  const serviceAvailable=state.ready&&!chatAvailabilityError()&&state.meta?.flags?.assistant_enabled!==false;
  const liveDock = active || voice.stopping || Boolean(voice.recoveryTimer);
  const label = !active && !voice.stopping && exhausted ? (fr ? 'Temps de voix écoulé' : 'Voice time used') :
    (voice.stopping ? (fr ? 'Fermeture…' : 'Ending…') :
      voice.presentationResume ? (fr ? 'Reprise en attente…' : 'Resume pending…') : {
    connecting: fr ? 'Connexion…' : 'Connecting…',
    reconnecting: fr ? 'Reconnexion…' : 'Reconnecting…',
    listening: muted ? (fr ? 'Micro coupé' : 'Mic muted') : (fr ? 'À l’écoute' : 'Listening'),
    processing: fr ? 'Réflexion…' : 'Thinking…',
    speaking: fr ? 'Parle' : 'Speaking',
    error: fr ? 'Voix indisponible' : 'Voice unavailable'
  }[phase]) || (state.busy && !expanded ? (fr ? 'Réponse…' : 'Replying…') : '');
  state.conversation = expanded ? 'expanded' : 'minimized';
  els.pill.dataset.state = phase;
  els.pill.dataset.compose = state.busy ? 'generating' : typing ? 'typing' : 'idle';
  els.pill.dataset.conversation = state.conversation;
  els.pill.dataset.feedback = state.notice || state.voiceError ? 'error' : 'none';
  els.pill.dataset.allowance = exhausted ? 'exhausted' : 'available';
  els.pill.dataset.live = String(liveDock);
  els.pill.dataset.unread = String(state.unread);
  els.pill.dataset.muted = String(muted);
  els.pill.dataset.presentation = !state.presentation.active ? 'inactive' : state.presentation.paused ? 'paused' : 'running';
  els.pill.dataset.service = serviceAvailable ? 'ready' : 'unavailable';
  els.pill.dataset.sheet = String(isPhoneSheetViewport());
  updatePanelInteractionMode();
  const compactVoiceDock = matchMedia('(pointer: coarse), (max-width: 760px), (max-width: 1000px) and (max-height: 500px)').matches;
  if (compactVoiceDock && !liveDock) {
    els.composeBar.append(els.send);
    els.send.removeAttribute('form');
    els.composeBar.insertBefore(els.pillVoice, els.send);
    els.composeBar.insertBefore(els.voiceControls, els.pillVoice);
  } else {
    els.dockRow.insertBefore(els.voiceControls, els.dockEntry);
    if (compactVoiceDock && liveDock) {
      els.voiceControls.append(els.pillVoice);
      if (typing) {
        els.voiceControls.append(els.send);
        els.send.setAttribute('form', els.form.id);
      } else {
        els.composeBar.append(els.send);
        els.send.removeAttribute('form');
      }
    } else {
      els.composeBar.append(els.send);
      els.send.removeAttribute('form');
      els.composeBar.insertBefore(els.pillVoice, els.send);
    }
  }
  els.pillLabel.hidden = !label;
  if (els.pillLabel.textContent !== label) els.pillLabel.textContent = label;
  if (els.statusIcon) {
    els.statusIcon.title = serviceAvailable
      ? (fr ? 'Nupa fonctionne' : 'Nupa is working')
      : (fr ? 'Nupa est indisponible' : 'Nupa is unavailable');
  }
  els.dockNotice.hidden = !notice;
  if (els.dockNotice.textContent !== notice) els.dockNotice.textContent = notice;
  const conversationLabel = expanded ? (fr ? 'Réduire la conversation' : 'Collapse conversation') : (fr ? 'Ouvrir la conversation' : 'Open conversation');
  els.pillText.setAttribute('aria-label', conversationLabel);
  els.pillText.setAttribute('aria-expanded', String(expanded));
  els.pillText.title = conversationLabel;
  els.pillText.hidden = expanded && !(active && compactVoiceDock);
  els.disclaimer.hidden = !expanded;
  if (!expanded) {
    delete els.pill.dataset.positioned;
    els.pill.style.removeProperty('left');
    els.pill.style.removeProperty('top');
  }
  els.pillVoice.classList.toggle('is-active', active);
  els.pillVoice.hidden = !active && (typing || state.meta?.flags?.live_enabled === false);
  els.pillVoice.disabled = state.voice === 'connecting' || state.voice === 'reconnecting' || voice.stopping || state.resetting || (!active && exhausted);
  if (active) els.pillVoice.setAttribute('aria-pressed', String(muted));
  else els.pillVoice.removeAttribute('aria-pressed');
  const micLabel = fr
    ? (active ? (muted ? 'Activer le microphone' : 'Couper le microphone') : 'Démarrer la voix avec Nupa')
    : (active ? (muted ? 'Unmute microphone' : 'Mute microphone') : 'Start voice with Nupa');
  els.pillVoice.setAttribute('aria-label', micLabel);
  els.pillVoice.title = exhausted
    ? (fr ? 'Temps de voix écoulé' : 'Voice time used')
    : micLabel;
  const stoppable = Boolean(state.chatCancel);
  els.send.hidden = !typing && !stoppable;
  els.send.type = stoppable ? 'button' : 'submit';
  els.send.querySelector('path').toggleAttribute('hidden', stoppable);
  els.send.querySelector('rect').toggleAttribute('hidden', !stoppable);
  const sendLabel = stoppable ? (fr ? 'Arrêter la réponse' : 'Stop response') : (fr ? 'Envoyer le message' : 'Send message');
  els.send.setAttribute('aria-label', sendLabel);
  els.send.title = sendLabel;
  els.send.disabled = !stoppable && (state.busy || state.submitting || state.resetting);
  els.reset.disabled = state.busy || state.submitting || state.resetting || voice.stopping;
  const presentation = voice.active && !voice.stopping && state.voice !== 'connecting' && state.presentation.active;
  if (els.pillPause) {
    els.pillPause.hidden = !presentation || state.presentation.paused;
    const text = fr ? 'Mettre la présentation en pause' : 'Pause presentation';
    els.pillPause.setAttribute('aria-label', text);
    els.pillPause.title = text;
  }
  if (els.pillResume) {
    els.pillResume.hidden = !presentation || !state.presentation.paused;
    const text = fr ? 'Reprendre la présentation' : 'Resume presentation';
    els.pillResume.setAttribute('aria-label', text);
    els.pillResume.title = text;
  }
  if (els.pillEnd) {
    els.pillEnd.hidden = !liveDock;
    els.pillEnd.disabled = voice.stopping;
    const text = fr ? 'Terminer la session vocale' : 'End live session';
    els.pillEnd.setAttribute('aria-label', text);
    els.pillEnd.title = text;
  }
  updateDockReserve();
}

let exhaustedNotice = '';

function voiceAllowanceExhausted() {
  return voice.allowance?.remainingMs === 0 && voice.allowance.resetsAt > Date.now();
}

function updateVoiceAllowance() {
  const allowance = voice.allowance;
  const exhausted = voiceAllowanceExhausted();
  const notice = exhausted ? voiceErrorMessage({ code: 'VOICE_ALLOWANCE_EXHAUSTED', details: allowance }) : '';
  if (notice && notice !== exhaustedNotice) showVoiceError(notice);
  else if (!notice && exhaustedNotice && state.voiceError === exhaustedNotice) clearVoiceError();
  exhaustedNotice = notice;
}

function updateLegalCopy() {
  const fr = state.locale === 'fr';
  if (els.consentKicker) els.consentKicker.textContent = fr ? 'Nupa · compagnon de portfolio IA' : 'Nupa · AI portfolio companion';
  if (els.consentIntro) {
    els.consentIntro.textContent = fr ? 'Voici Nupa.' : 'Meet Nupa.';
  }
  if (els.consentLede) {
    els.consentLede.textContent = fr
      ? 'Votre compagnon de portfolio intelligent. Explorez, posez des questions et découvrez le travail de Nour à votre rythme.'
      : 'Your intelligent portfolio companion. Explore, ask questions and discover Nour’s work at your own pace.';
  }
  if (els.consentPrivacy) {
    els.consentPrivacy.textContent = fr
      ? 'Le texte et la voix sont traités par Google Gemini selon les conditions des services payants, qui n’utilisent pas les requêtes ni les réponses pour améliorer les produits de Google. Les conversations sont conservées jusqu’à 7 jours après la dernière activité et peuvent être consultées par l’administrateur du site pour le soutien et la sécurité. Pendant votre navigation, Nupa reçoit aussi la vue actuelle du portfolio et le texte du portfolio que vous sélectionnez comme contexte; elle ne capture pas votre écran ni le contenu d’autres onglets. Gardez les renseignements sensibles, confidentiels ou concernant des tiers hors du clavardage; fournissez uniquement les coordonnées demandées dans le formulaire de demande. Ne saisissez jamais de mot de passe, de clé d’accès ou de code de récupération dans le clavardage.'
      : 'Text and voice are processed by Google Gemini under Google’s paid API terms, which do not use prompts or responses to improve Google’s products. Conversations are kept for up to 7 days after the last activity and can be reviewed by the site administrator for support and security. While you browse, Nupa also receives the current portfolio view and any portfolio text you select as context; it does not capture your screen or other browser content. Keep sensitive, confidential and third-party details out of chat; provide only requested contact details in the first-party inquiry form. Never enter a password, access key or recovery code in chat.';
  }
  if (els.consentAccept) {
    if (els.consentAgeCopy) els.consentAgeCopy.textContent = fr ? 'Je confirme avoir 18 ans ou plus.' : 'I confirm I am 18 or older.';
    if (els.consentLegalPrefix) els.consentLegalPrefix.textContent = fr ? 'J’accepte les' : 'I agree to the';
    if (els.consentLegalJoin) els.consentLegalJoin.textContent = fr ? 'et reconnais avoir lu la' : 'and acknowledge the';
    if (els.consentTermsLink) els.consentTermsLink.textContent = fr ? 'Conditions d’utilisation' : 'Terms of Use';
    if (els.consentPrivacyLink) els.consentPrivacyLink.textContent = fr ? 'Politique de confidentialité' : 'Privacy Policy';
  }
  if (els.consentDismiss) els.consentDismiss.textContent = fr ? 'Pas maintenant' : 'Not now';
  if (els.consentBtn) {
    els.consentBtn.textContent = fr ? 'Explorons' : 'Let’s explore';
    els.consentBtn.setAttribute('aria-label', fr
      ? 'Explorons après confirmation de l’âge et acceptation des Conditions et de la Politique de confidentialité'
      : 'Let’s explore after separately confirming your age and accepting the Terms and Privacy Policy');
  }
  if (els.tourKicker) els.tourKicker.textContent = fr ? 'Visite vocale' : 'Voice tour';
  if (els.tourTitle) els.tourTitle.textContent = fr ? 'Explorez avec Nupa.' : 'Explore with Nupa.';
  if (els.tourLede) {
    els.tourLede.textContent = fr
      ? 'Laissez Nupa vous guider à travers le travail de Nour dans une présentation vocale en direct.'
      : 'Let Nupa guide you through Nour’s work in a live, spoken presentation.';
  }
  if (els.tourCopy) {
    els.tourCopy.textContent = fr
      ? 'Nupa utilisera votre microphone et transmettra l’audio à Google Gemini pour un traitement en temps réel. Les transcriptions sont conservées jusqu’à 7 jours après la dernière activité et peuvent être consultées par l’administrateur du site pour le soutien et la sécurité. Nupa reçoit aussi la vue actuelle du portfolio et le texte du portfolio que vous sélectionnez comme contexte; elle ne capture pas votre écran ni le contenu d’autres onglets. Gardez les renseignements sensibles et les identifiants secrets hors du clavardage; utilisez uniquement les champs demandés dans le formulaire de demande.'
      : 'Nupa will use your microphone and stream audio to Google Gemini for real-time processing. Transcripts are kept for up to 7 days after the last activity and can be reviewed by the site administrator for support and security. Nupa also receives the current portfolio view and any portfolio text you select as context; it does not capture your screen or other browser content. Keep sensitive details and credentials out of chat; use only requested fields in the first-party inquiry form.';
  }
  if (els.tourLegal) {
    els.tourLegal.innerHTML = fr
      ? 'En démarrant la visite vocale, vous autorisez l’accès au microphone pour cet onglet. Vous pouvez arrêter en tout temps. <a href="/privacy/" target="_blank" rel="noopener">Politique de confidentialité</a> · <a href="/terms/" target="_blank" rel="noopener">Conditions d’utilisation</a>'
      : 'By starting the voice tour, you allow microphone access for this tab. You can stop at any time. <a href="/privacy/" target="_blank" rel="noopener">Privacy Policy</a> · <a href="/terms/" target="_blank" rel="noopener">Terms of Use</a>';
  }
  if (els.tourStart) {
    els.tourStart.textContent = fr ? 'Autoriser le microphone et démarrer' : 'Allow microphone and start';
    els.tourStart.setAttribute('aria-label', fr
      ? 'Autoriser le microphone et démarrer la visite vocale de Nupa'
      : 'Allow microphone and start the Nupa voice tour');
  }
  if (els.tourText) els.tourText.textContent = fr ? 'Utiliser le clavardage texte' : 'Use text chat instead';
  if (els.tourDismiss) els.tourDismiss.textContent = fr ? 'Pas maintenant' : 'Not now';
  if (els.micCopy) {
    els.micCopy.textContent = fr
      ? 'La voix de Nupa utilise votre microphone et transmet l’audio à Google Gemini pour un traitement en temps réel. Les transcriptions sont conservées jusqu’à 7 jours après la dernière activité. Gardez les renseignements sensibles, confidentiels et les identifiants secrets hors du clavardage.'
      : 'Nupa’s voice uses your microphone and streams audio to Google Gemini for real-time processing. Transcripts are stored for up to 7 days after the last activity. Keep sensitive, confidential details and credentials out of chat.';
  }
  if (els.micAllow) els.micAllow.textContent = fr ? 'Autoriser le microphone' : 'Allow microphone';
  if (els.micCancel) els.micCancel.textContent = fr ? 'Annuler' : 'Cancel';
  if (els.disclaimer) {
    els.disclaimer.innerHTML = fr
      ? 'Nupa peut se tromper. Gardez les identifiants secrets et renseignements sensibles hors du clavardage; utilisez uniquement les coordonnées demandées dans le formulaire. <a href="/privacy/" target="_blank" rel="noopener">Confidentialité</a> · <a href="/terms/" target="_blank" rel="noopener">Conditions</a>'
      : 'Nupa can make mistakes. Keep credentials and sensitive details out of chat; provide only requested contact details in the first-party form. <a href="/privacy/" target="_blank" rel="noopener">Privacy</a> · <a href="/terms/" target="_blank" rel="noopener">Terms</a>';
  }
}

function showGate(message = '') {
  if (!els.gate) return;
  updateLegalCopy();
  if (els.tour) els.tour.hidden = true;
  els.gate.hidden = false;
  els.consent.hidden = true;
  els.body.hidden = true;
  els.gateError.textContent = message;
  if (!els.panel.hidden) setTimeout(() => els.gateInput?.focus({ preventScroll: true }), 40);
}

function showConsent(intent = 'panel') {
  if (!els.consent) return;
  state.consentIntent = intent;
  state.ready = false;
  updateLegalCopy();
  els.panel.hidden = true;
  els.gate.hidden = true;
  els.body.hidden = true;
  els.consent.hidden = false;
  els.consentError.textContent = '';
  updatePill();
  setTimeout(() => els.consentAge?.focus({ preventScroll: true }), 40);
}

function showBody() {
  updateLegalCopy();
  els.gate.hidden = true;
  els.consent.hidden = true;
  els.body.hidden = false;
}

function showMicConsent() {
  if (sessionStorage.getItem(MIC_CONSENT_STORE) === '1') return Promise.resolve(true);
  if (!els.micGate || !els.micConsent) return Promise.resolve(false);
  updateLegalCopy();
  return new Promise((resolve) => {
    state.micConsentResolver = resolve;
    els.micGate.hidden = false;
    els.micAllow?.focus({ preventScroll: true });
  });
}

function resolveMicConsent(allowed) {
  if (!els.micGate) return;
  els.micGate.hidden = true;
  const resolve = state.micConsentResolver;
  state.micConsentResolver = null;
  if (resolve) resolve(Boolean(allowed));
}

function showVoiceError(message) {
  state.voiceError = message || '';
  if (!els.voiceError) return;
  els.voiceError.textContent = state.voiceError;
  els.voiceError.hidden = !state.voiceError;
  updatePill();
}

function clearVoiceError() {
  state.voiceError = '';
  if (els.voiceError) {
    els.voiceError.hidden = true;
    els.voiceError.textContent = '';
  }
  updatePill();
}

function nextUtcMidnight(now = Date.now()) {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
}

function nextUtcMonth(now = Date.now()) {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
}

function conversationLocale() {
  if (state.conversationLocale === 'fr' || state.conversationLocale === 'en') return state.conversationLocale;
  return state.locale === 'fr' ? 'fr' : 'en';
}

function formatVoiceReset(ms, locale = state.locale) {
  const when = new Date(Number(ms) || nextUtcMidnight());
  try {
    return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-CA' : undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short'
    }).format(when);
  } catch {
    return when.toLocaleString();
  }
}

function friendlyAiMessage(error, locale = conversationLocale()) {
  if (error?.code === 'CHAT_TIMEOUT') return locale === 'fr'
    ? 'La réponse a pris trop de temps. Votre brouillon est conservé.' : 'The response took too long. Your draft is still here.';
  if (error?.code === 'VOICE_TURN_BUSY') return locale === 'fr'
    ? 'Attendez la fin du tour vocal, puis renvoyez votre message.' : 'Wait for the voice turn to finish, then send your message again.';
  if (error?.code === 'VOICE_TURN_INTERRUPTED' || error?.code === 'ENDED') return locale === 'fr'
    ? 'Le tour vocal a été interrompu. Votre brouillon est conservé.' : 'The voice turn was interrupted. Your draft is still here.';
  const fr = locale === 'fr';
  const code = error?.code || '';
  const details = error?.details || {};
  if (code === 'MONTHLY_BUDGET_EXHAUSTED' || (code === 'BUDGET_EXCEEDED' && details.scope === 'monthly')) {
    return fr
      ? 'Nupa a atteint son budget mensuel. Vous pouvez continuer à explorer le portfolio; le clavardage IA reprendra le mois prochain.'
      : 'Nupa has reached its monthly budget. You can keep exploring the portfolio; AI chat will return next month.';
  }
  if (code === 'DAILY_BUDGET_EXHAUSTED' || (code === 'BUDGET_EXCEEDED' && details.scope !== 'monthly')) {
    const reset = details.resetsAt ? formatVoiceReset(details.resetsAt, locale) : '';
    return fr
      ? `Nupa se repose pour aujourd’hui. Le portfolio reste entièrement accessible${reset ? `; le clavardage revient après ${reset} (heure locale)` : ''}.`
      : `Nupa is resting for today. The portfolio remains fully available${reset ? `; chat returns after ${reset} your time` : ''}.`;
  }
  if (code === 'RATE_LIMITED') {
    return fr
      ? 'Nupa reçoit trop de demandes. Attendez quelques minutes, puis réessayez. Le portfolio reste accessible.'
      : 'Nupa is receiving too many requests. Wait a few minutes, then try again. The portfolio remains available.';
  }
  if (code === 'NETWORK_ERROR') {
    return fr
      ? 'La connexion à Nupa a échoué. Vérifiez votre connexion et réessayez.'
      : 'The connection to Nupa failed. Check your connection and try again.';
  }
  if (code === 'GEMINI_TEXT_HTTP_ERROR' || code === 'GEMINI_TEXT_TIMEOUT') {
    const status = Number(error?.status);
    if (code === 'GEMINI_TEXT_TIMEOUT' || status === 504) {
      return fr
        ? 'La réponse du modèle texte Gemini a expiré. Réessayez dans un instant; le portfolio reste accessible.'
        : 'The Gemini text model timed out. Try again shortly; the portfolio remains available.';
    }
    if (status === 402) {
      return fr
        ? 'Le clavardage texte de Nupa est temporairement indisponible : les crédits prépayés de l’API Gemini de Google sont épuisés. La voix peut aussi être indisponible; le portfolio demeure accessible.'
        : 'Nupa text chat is temporarily unavailable because Google Gemini’s prepayment credits are depleted. Voice may also be unavailable; the portfolio remains accessible.';
    }
    if (status === 429) {
      return fr
        ? 'Le clavardage texte de Nupa est temporairement indisponible : le quota ou la limite de débit du modèle texte Gemini est atteint. La voix peut rester disponible; réessayez bientôt.'
        : 'Nupa text chat is temporarily unavailable because the Gemini text model quota or rate limit has been reached. Voice may still be available; try text again shortly.';
    }
    if (status >= 500) {
      return fr
        ? 'Le clavardage texte de Nupa est temporairement indisponible en raison d’un problème du fournisseur texte Gemini. La voix peut rester disponible; réessayez bientôt.'
        : 'Nupa text chat is temporarily unavailable because the Gemini text provider is having a problem. Voice may still be available; try again shortly.';
    }
    return fr
      ? `Le clavardage texte de Nupa a été refusé par l’API Gemini${Number.isFinite(status) ? ` (HTTP ${status})` : ''}. Le portfolio reste accessible.`
      : `Nupa text chat was rejected by the Gemini text API${Number.isFinite(status) ? ` (HTTP ${status})` : ''}. The portfolio remains available.`;
  }
  if (code === 'UNAVAILABLE' || error?.status === 503) {
    return fr
      ? 'Nupa est temporairement indisponible. Vous pouvez continuer à explorer le portfolio.'
      : 'Nupa is temporarily unavailable. You can keep exploring the portfolio.';
  }
  return fr
    ? 'Nupa est temporairement indisponible. Vous pouvez continuer à explorer le portfolio.'
    : 'Nupa is temporarily unavailable. You can keep exploring the portfolio.';
}

function pauseAi(error) {
  const code = error?.code || '';
  const details = error?.details || {};
  if (code === 'MONTHLY_BUDGET_EXHAUSTED' || (code === 'BUDGET_EXCEEDED' && details.scope === 'monthly')) {
    state.aiPausedUntil = Number(details.resetsAt) || nextUtcMonth();
  } else if (code === 'DAILY_BUDGET_EXHAUSTED' || code === 'BUDGET_EXCEEDED') {
    state.aiPausedUntil = Number(details.resetsAt) || nextUtcMidnight();
  } else if (code === 'RATE_LIMITED' || (code === 'GEMINI_TEXT_HTTP_ERROR' && [402, 429].includes(Number(error?.status)))) {
    state.aiPausedUntil = Date.now() + 5 * 60_000;
  } else {
    state.aiPausedUntil = Date.now() + 60_000;
  }
  state.aiPauseError = error;
  updateAvailability();
}

function clearChatNotice() {
  if (chatNoticeTimer) clearTimeout(chatNoticeTimer);
  chatNoticeTimer = null;
  state.notice = null;
}

function showChatNotice(message) {
  clearChatNotice();
  state.notice = { message, locale: conversationLocale() };
  renderThread({ forceScroll: true });
  updatePill();
  chatNoticeTimer = setTimeout(() => {
    clearChatNotice();
    renderThread();
    updatePill();
  }, CHAT_NOTICE_MS);
}

function clearChatStatus() {
  state.aiPausedUntil = 0;
  state.aiPauseError = null;
  updateAvailability();
}

function chatAvailabilityError() {
  if (state.initError) return state.initError;
  if (Date.now() < state.aiPausedUntil) return state.aiPauseError;
  if (state.meta?.flags?.text_enabled === false) return { code: 'UNAVAILABLE' };
  return null;
}

function updateAvailability() {
  if (availabilityTimer) clearTimeout(availabilityTimer);
  availabilityTimer = null;
  if (!els.availability) return;
  const error = chatAvailabilityError();
  els.availability.hidden = !error;
  if (els.availability.hidden) {
    els.availability.textContent = '';
    return;
  }
  const kind = chatErrorStatus(error);
  const label = availabilityLabel(kind, conversationLocale());
  els.availability.textContent = label;
  els.availability.lang = conversationLocale();
  els.availability.title = friendlyAiMessage(error);
  els.availability.dataset.kind = kind;
  if (Date.now() < state.aiPausedUntil && state.aiPausedUntil !== Number.MAX_SAFE_INTEGER) {
    availabilityTimer = setTimeout(updateAvailability, Math.min(state.aiPausedUntil - Date.now(), 2_147_483_647));
  }
}

function voiceRetryDelay(details = {}) {
  const resetAt = Number(details.resetsAt);
  const retryAfterMs = Number(details.retryAfterMs);
  const remainingMs = Number.isFinite(resetAt) && resetAt > 0
    ? resetAt - Date.now()
    : retryAfterMs;
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return null;
  const seconds = Math.ceil(remainingMs / 1000);
  if (seconds < 60) return { en: `${seconds} seconds`, fr: `${seconds} secondes` };
  const minutes = Math.ceil(seconds / 60);
  return {
    en: `${minutes} minute${minutes === 1 ? '' : 's'}`,
    fr: `${minutes} minute${minutes === 1 ? '' : 's'}`
  };
}

function voiceErrorMessage(error) {
  const code = error?.code || '';
  const name = error?.name || '';
  const details = error?.details || {};
  const fr = state.locale === 'fr';
  const reset = formatVoiceReset(details.resetsAt);
  if (code === 'VOICE_ALLOWANCE_EXHAUSTED') {
    return fr ? `Vos dix minutes de voix sont épuisées. La voix revient le ${reset}; le clavardage reste disponible.`
      : `Your ten minutes of voice are used up. Voice resets ${reset}; text chat remains available.`;
  }
  if (code === 'VOICE_PERIOD_RESET') {
    return fr ? 'Votre temps de voix a été renouvelé. Relancez la voix pour continuer.'
      : 'Your voice allowance has reset. Start voice again to continue.';
  }
  if (code === 'DAILY_BUDGET_EXHAUSTED' || (code === 'BUDGET_EXCEEDED' && details.scope === 'daily')) {
    return fr
      ? `La voix est temporairement indisponible : l’allocation vocale du jour est épuisée. Elle se réinitialise le ${reset} (heure locale).`
      : `Voice is temporarily unavailable because today's Nupa voice allowance has been used. It resets ${reset} your time.`;
  }
  if (code === 'MONTHLY_BUDGET_EXHAUSTED' || (code === 'BUDGET_EXCEEDED' && details.scope === 'monthly')) {
    return fr
      ? 'La voix et le clavardage sont temporairement indisponibles : le budget mensuel de Nupa est épuisé. Ils seront rétablis le mois prochain.'
      : 'Voice and chat are temporarily unavailable because Nupa has reached its monthly budget. They reset next month.';
  }
  if (code === 'LIVE_SESSION_LIMIT') {
    if (state.meta?.voiceGateway) {
      return fr ? 'La voix est déjà active ou à pleine capacité. Réessayez dès qu’une connexion se libère.'
        : 'Voice is already active or at capacity. Try again when a connection closes.';
    }
    if (details.resetsAt) {
      return fr
        ? `La limite quotidienne de sessions vocales est atteinte. Réessayez après le ${reset} (heure locale).`
        : `The daily voice session limit has been reached. Try again after ${reset} your time.`;
    }
    return fr
      ? 'La capacité vocale est temporairement pleine. Une seule session active est permise par visiteur; un jeton de fournisseur retenu ou un autre visiteur peut encore compter dans la capacité. Le clavardage texte reste disponible; réessayez après l’expiration du jeton retenu.'
      : 'Voice capacity is temporarily full. One active session per visitor is allowed; a retained provider token or another visitor may still count toward capacity. Text chat remains available; try again after the retained token expires.';
  }
  if (code === 'VOICE_START_RATE_LIMITED') {
    const delay = voiceRetryDelay(details);
    const retry = delay
      ? (fr ? ` Réessayez dans ${delay.fr}.` : ` Try again in ${delay.en}.`)
      : (fr ? ' Réessayez dans un instant.' : ' Try again shortly.');
    if (details.scope === 'global') {
      return fr
        ? `La voix de Nupa est temporairement occupée.${retry}`
        : `Nupa voice is temporarily busy.${retry}`;
    }
    if (details.scope === 'client') {
      return fr
        ? `Trop de démarrages vocaux depuis ce navigateur.${retry}`
        : `Too many voice starts from this browser.${retry}`;
    }
    return fr
      ? `Vous avez démarré la voix trop souvent en peu de temps.${retry}`
      : `Voice was started too many times in a short period.${retry}`;
  }
  if (code === 'VOICE_STREAM_RATE_LIMITED') {
    if (details.scope === 'text_per_minute') {
      const delay = voiceRetryDelay(details);
      const retry = delay
        ? (fr ? ` Réessayez dans ${delay.fr}.` : ` Try again in ${delay.en}.`)
        : (fr ? ' Réessayez à la prochaine minute.' : ' Try again next minute.');
      return fr
        ? `La limite de texte vocale de cette minute est atteinte.${retry}`
        : `The voice text limit for this minute has been reached.${retry}`;
    }
    return fr
      ? 'Le flux du microphone a dépassé une limite de sécurité. Relancez la voix; si cela se reproduit, attendez un instant.'
      : 'Microphone traffic exceeded a safety limit. Restart voice; if it happens again, wait a moment and retry.';
  }
  if (code === 'VOICE_INPUT_RATE_LIMITED') {
    const delay = voiceRetryDelay(details);
    const retry = delay
      ? (fr ? ` Réessayez dans ${delay.fr}.` : ` Try again in ${delay.en}.`)
      : (fr ? ' Réessayez à la prochaine minute.' : ' Try again next minute.');
    return fr
      ? `La limite d’entrée vocale de cette minute est atteinte.${retry}`
      : `The voice input limit for this minute has been reached.${retry}`;
  }
  if (code === 'RATE_LIMITED') {
    const delay = voiceRetryDelay(details);
    const retry = delay
      ? (fr ? ` Réessayez dans ${delay.fr}.` : ` Try again in ${delay.en}.`)
      : (fr ? ' Réessayez dans un instant.' : ' Try again shortly.');
    if (details.scope === 'global') {
      return fr
        ? `Le service vocal de Nupa est très sollicité.${retry}`
        : `Nupa voice is busy right now.${retry}`;
    }
    return fr
      ? `Le service vocal reçoit trop de demandes depuis ce navigateur.${retry}`
      : `The voice service is receiving too many requests from this browser.${retry}`;
  }
  if (['SETUP_TIMEOUT', 'VOICE_RESPONSE_TIMEOUT', 'MICROPHONE_TIMEOUT'].includes(code)) {
    return code === 'MICROPHONE_TIMEOUT'
      ? (fr ? 'Le microphone n’a pas répondu. Vérifiez vos autorisations et réessayez.' : 'The microphone did not respond. Check its permissions and try again.')
      : (fr ? 'La voix n’a pas répondu à temps. Vous pouvez continuer en texte.' : 'Voice did not respond in time. You can continue in text.');
  }
  if (['INVALID_FRAME', 'DISCONNECTED', 'PROVIDER_CLOSE', 'GATEWAY_TIMEOUT', 'TRANSPORT_ERROR', 'CLOSE_UNCONFIRMED'].includes(code)) {
    return fr
      ? 'La connexion vocale a été interrompue. Relancez la voix pour continuer dans la même conversation.'
      : 'The voice connection was interrupted. Start voice again to continue in the same conversation.';
  }
  if (code === 'UNAVAILABLE') {
    return fr
      ? 'La voix est temporairement désactivée. Le clavardage texte reste disponible.'
      : 'Voice is temporarily disabled. Text chat is still available.';
  }
  if (code === 'PROVIDER_QUOTA' || code === 'PROVIDER_BILLING' || isQuotaCloseReason(error?.message)) {
    if (code === 'PROVIDER_BILLING' || isPrepaymentDepleted(error?.message)) {
      return fr
        ? 'La voix est temporairement indisponible : les crédits prépayés de l’API Gemini sont épuisés. Le clavardage texte peut aussi être indisponible jusqu’au rétablissement du financement du projet Google; le portfolio reste accessible.'
        : 'Voice is temporarily unavailable because the Google Gemini prepayment credits are depleted. Text chat may also be unavailable until the Google project is funded; the portfolio remains accessible.';
    }
    return fr
      ? 'La voix est temporairement indisponible : la limite de quota ou de facturation de l’API Gemini est atteinte. Le clavardage texte reste disponible.'
      : 'Voice is temporarily unavailable because the Gemini API quota or billing limit has been reached. Text chat remains available.';
  }
  if (['PROVIDER_CREDENTIALS', 'PROVIDER_REJECTED', 'INVALID_TICKET', 'FORBIDDEN'].includes(code)) {
    return fr ? 'La connexion vocale a été refusée. Vous pouvez continuer en texte.' : 'The voice connection was rejected. You can continue in text.';
  }
  if (code === 'GEMINI_LIVE_TOKEN_ERROR' || code === 'GEMINI_LIVE_TIMEOUT' || code === 'PROVIDER_ERROR' || (error?.status >= 500 && error?.status < 600)) {
    return fr
      ? 'La voix est temporairement indisponible en raison d’un problème du fournisseur vocal. Le portfolio et le clavardage texte restent accessibles; réessayez bientôt.'
      : 'Voice is temporarily unavailable because of a voice-provider problem. The portfolio and text chat remain available; try again shortly.';
  }
  if (code === 'NOT_FOUND') {
    return fr
      ? 'Votre session Nupa a expiré. Rouvrez l’assistant et réessayez.'
      : 'Your Nupa session expired. Reopen the assistant and try again.';
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return fr
      ? 'Ce navigateur ne prend pas en charge l’accès au microphone.'
      : 'This browser does not support microphone access.';
  }
  if (code === 'NETWORK_ERROR' || error instanceof TypeError) {
    return fr
      ? 'La voix n’a pas pu démarrer : la connexion a échoué. Vérifiez votre connexion et réessayez.'
      : 'Voice could not start because the connection failed. Check your connection and try again.';
  }
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return fr
      ? 'L’accès au microphone a été refusé. Autorisez le microphone dans votre navigateur et réessayez.'
      : 'Microphone access was blocked. Allow microphone access in your browser and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return fr
      ? 'Aucun microphone utilisable n’a été trouvé. Vérifiez votre microphone et réessayez.'
      : 'No working microphone was found. Check your microphone and try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return fr
      ? 'Le microphone est indisponible ou utilisé par une autre application. Vérifiez-le et réessayez.'
      : 'The microphone is unavailable or in use by another app. Check it and try again.';
  }
  return fr ? 'La voix n’a pas pu démarrer. Réessayez.' : 'Voice could not start. Try again.';
}

let dockAnimation;
function animateDock(from) {
  dockAnimation?.cancel();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const to = els.pill.getBoundingClientRect();
  const positioned = els.pill.dataset.positioned === 'true' && window.innerWidth > 760;
  const dx = from.left - to.left + (positioned ? 0 : (from.width - to.width) / 2);
  const dy = from.top - to.top + (positioned ? 0 : from.height - to.height);
  dockAnimation = els.pill.animate([
    { width: `${from.width}px`, height: `${from.height}px`, transform: `translate(${dx}px, ${dy}px)` },
    { width: `${to.width}px`, height: `${to.height}px`, transform: 'none' }
  ], {
    duration: 280, easing: 'cubic-bezier(.2,.9,.25,1)'
  });
}

async function openPanel({ focus = false } = {}) {
  if (!state.consent) {
    showConsent();
    return;
  }
  state.unread = false;
  const from = els.panel.hidden ? els.pill.getBoundingClientRect() : null;
  els.panel.hidden = false;
  if (state.ready) showBody();
  updatePill();
  clampPanel();
  if (from) {
    animateDock(from);
    renderThread({ forceScroll: true });
  }
  if (!PUBLIC_ACCESS && !state.key) showGate();
  else if (!state.ready) await init();
  if (state.ready && !els.panel.hidden) {
    showBody();
    resizeComposer();
    if (focus) els.input.focus({ preventScroll: true });
  }
  updateContext();
  clampPanel();
  startExploreIntroIfNeeded();
}

function closePanel() {
  if (els.panel.hidden) return;
  const from = els.pill.getBoundingClientRect();
  if (document.activeElement === els.input) els.input.blur();
  els.panel.hidden = true;
  state.unread = false;
  updatePill();
  animateDock(from);
  els.pillText.focus({ preventScroll: true });
}

let voiceErrorTimer;
function setState(value) {
  clearTimeout(voiceErrorTimer);
  state.voice = value;
  if (value === 'idle' && !voiceAllowanceExhausted()) clearVoiceError();
  if (value === 'error') voiceErrorTimer = setTimeout(() => setState('idle'), 5000);
  updateVoiceAllowance();
  updatePill();
}

function updateContext() {
  if (!els.contextLabel) return;
  const status = window.NourOS?.getStatus?.();
  if (interfaceContext.selection?.targetId) {
    const selectedTarget = window.NourOS?.getPresentationTarget?.(interfaceContext.selection.targetId);
    if (!selectedTarget) clearSelectionContext();
  }
  const viewing = state.locale === 'fr' ? 'Vous consultez' : 'Viewing';
  if (!status) {
    els.contextLabel.innerHTML = `${viewing} <b>portfolio</b>`;
    return;
  }
  const project = status.context?.project;
  const about = status.context?.about;
  let label = status.section || 'portfolio';
  if (project?.open && project.id) {
    const title = PROJECT_BY_ID[project.id]?.title || project.id;
    label = `${title} · ${project.view || 'overview'}${project.nodeId ? ` · ${project.nodeId}` : ''}`;
  } else if (about?.open) {
    const chapter = about.chapterId ? CHAPTER_BY_ID[about.chapterId] : null;
    label = chapter ? `${state.locale === 'fr' ? 'Parcours' : 'Journey'} · ${chapter.label}` : (state.locale === 'fr' ? 'À propos de Nour' : 'About Nour');
  } else if (status.context?.contact?.open) {
    label = 'Contact';
  }
  els.contextLabel.innerHTML = `${viewing} <b>${escapeHtml(label)}</b>`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function routePathFromStatus(status) {
  return typeof status?.route === 'string'
    ? status.route
    : typeof status?.route?.path === 'string' ? status.route.path : '';
}

function portfolioContext() {
  const status = window.NourOS?.getStatus?.();
  if (!status) return null;
  const project = status.context?.project;
  const about = status.context?.about;
  return {
    section: status.section,
    route: routePathFromStatus(status),
    revision: interfaceContext.revision,
    projectId: project?.open ? project.id : null,
    projectView: project?.open ? project.view : null,
    nodeId: project?.open ? project.nodeId : null,
    chapterId: about?.open ? about.chapterId : null,
    view: project?.open ? 'project' : about?.open ? 'about' : status.context?.contact?.open ? 'contact' : 'portfolio',
    navigationSource: Date.now() <= aiNavUntil ? 'assistant' : 'visitor',
    presentation: {
      active: state.presentation.active,
      projectId: state.presentation.projectId,
      nodeId: state.presentation.nodeId,
      paused: state.presentation.paused,
      stepIndex: state.presentation.stepIndex,
      totalSteps: state.presentation.totalSteps,
      label: state.presentation.label
    },
    targets: window.NourOS?.getPresentationTargets?.({ visibleOnly: true, limit: 40 })?.targets || [],
    interaction: {
      selection: interfaceContext.selection ? { text: interfaceContext.selection.text, targetId: interfaceContext.selection.targetId, label: interfaceContext.selection.label, at: interfaceContext.selection.at, route: interfaceContext.selection.route } : null,
      hover: interfaceContext.hover ? { targetId: interfaceContext.hover.targetId, label: interfaceContext.hover.label, at: interfaceContext.hover.at, route: interfaceContext.hover.route } : null,
      focus: interfaceContext.focus ? { targetId: interfaceContext.focus.targetId, label: interfaceContext.focus.label, description: interfaceContext.focus.description, at: interfaceContext.focus.at, route: interfaceContext.focus.route } : null,
      click: interfaceContext.click ? { targetId: interfaceContext.click.targetId, label: interfaceContext.click.label, description: interfaceContext.click.description, at: interfaceContext.click.at, route: interfaceContext.click.route } : null,
      scroll: interfaceContext.scroll,
      activeScrollContainer: interfaceContext.activeScrollContainer,
      route: interfaceContext.route,
      recent: interfaceContext.recent.slice(0, 6),
      revision: interfaceContext.revision
    }
  };
}

function inNupaChrome(element) {
  return Boolean(element?.closest?.('.ainour-pill, .ainour-panel, .ainour-consent-overlay, .ainour-tour-overlay'));
}

function interactionTarget(element) {
  if (!element || inNupaChrome(element)) return null;
  try {
    const target = window.NourOS?.getTargetForElement?.(element);
    if (target) return target;
  } catch {}
  const label = String(element.innerText || element.textContent || element.getAttribute?.('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  return { id: null, kind: element.tagName?.toLowerCase() || 'element', label };
}

function rememberInteraction(type, element, extra = {}) {
  const target = interactionTarget(element);
  if (!target) return;
  if (type === 'click' && interfaceContext.selection) {
    const selectedTarget = interfaceContext.selection.targetId;
    if (!target.id || (selectedTarget && target.id !== selectedTarget)) clearSelectionContext();
  }
  const item = {
    type,
    targetId: target.id || null,
    label: target.label || '',
    description: target.description || '',
    at: Date.now(),
    route: currentRoutePath(),
    ...extra
  };
  if (type === 'hover') interfaceContext.hover = item;
  else if (type === 'focus') interfaceContext.focus = item;
  else if (type === 'click') interfaceContext.click = item;
  interfaceContext.recent = [item, ...interfaceContext.recent.filter((entry) => !(entry.type === item.type && entry.targetId === item.targetId))].slice(0, 8);
  bumpInterfaceRevision();
  sendLiveContextUpdate(type === 'click' || type === 'focus', { kind: type });
  updatePill();
}

function clearInteractionContext() {
  interfaceContext.hover = null;
  interfaceContext.focus = null;
  interfaceContext.click = null;
  interfaceContext.recent = [];
  interfaceContext.scroll = null;
  interfaceContext.activeScrollContainer = null;
  scrollTarget = null;
  completedTap = null;
  pointerGestures.clear();
  bumpInterfaceRevision();
}

function clearSelectionContext() {
  interfaceContext.selection = null;
  interfaceContext.recent = interfaceContext.recent.filter((entry) => entry.type !== 'selection');
  bumpInterfaceRevision();
}

function captureSelection() {
  const selection = window.getSelection();
  const text = String(selection?.toString?.() || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!text) {
    // Browser focus changes can clear the visual selection. Keep the last
    // meaningful selection until the visitor selects something else or clicks
    // a different target.
    return;
  }
  const range = selection.rangeCount ? selection.getRangeAt(0) : null;
  const anchor = selection.anchorNode?.nodeType === 1 ? selection.anchorNode : selection.anchorNode?.parentElement;
  const focus = selection.focusNode?.nodeType === 1 ? selection.focusNode : selection.focusNode?.parentElement;
  const common = range?.commonAncestorContainer?.nodeType === 1
    ? range.commonAncestorContainer
    : range?.commonAncestorContainer?.parentElement;
  const element = [anchor, focus, common].find((candidate) =>
    candidate && !inNupaChrome(candidate) && candidate.closest('main, #mainContent, #carouselPanel, #project, #aboutView, #contactPanel'));
  if (!element || inNupaChrome(element)) return;
  if (element.closest('input, textarea, select, [contenteditable="true"]')) {
    clearSelectionContext();
    return;
  }
  if (!element.closest('main, #mainContent, #carouselPanel, #project, #aboutView, #contactPanel')) {
    clearSelectionContext();
    return;
  }
  const target = interactionTarget(element);
  const previous = interfaceContext.selection;
  const now = Date.now();
  if (previous && previous.text === text && previous.targetId === (target?.id || null) && now - previous.at < 300) return;
  interfaceContext.selection = {
    text,
    targetId: target?.id || null,
    label: target?.label || '',
    at: now,
    route: currentRoutePath()
  };
  for (const gesture of pointerGestures.values()) {
    if (text !== gesture.selectionBefore) gesture.selectionChanged = true;
  }
  interfaceContext.recent = [{
    type: 'selection', targetId: target?.id || null, label: text.slice(0, 80), at: now, route: currentRoutePath()
  }, ...interfaceContext.recent].slice(0, 8);
  if (voice.autoPresentation && state.presentation.active) {
    voice.autoPresentation = false;
    voice.autoStartedAt = 0;
    state.presentation = { ...state.presentation, paused: true };
    liveDiagnostic('presentation_pause', { reason: 'selection', targetId: target?.id || null, voiceState: state.voice });
    window.NourOS?.applyPresentationAction?.({ type: 'presentationPause' });
    clearVisualTimers();
    updatePill();
  }
  bumpInterfaceRevision();
  liveDiagnostic('selection_captured', { targetId: target?.id || null, length: text.length });
  sendLiveContextUpdate(true, { selection: true });
  updatePill();
}

function scheduleSelectionCapture() {
  if (selectionTimer) clearTimeout(selectionTimer);
  selectionTimer = setTimeout(() => {
    selectionTimer = null;
    captureSelection();
  }, 40);
}

function scheduleHoverCapture(event) {
  if (event.pointerType === 'touch') return;
  const element = event.target?.closest?.('[data-flow-node], .os-card, .project-card, .pro-narrative p, .pw-contribution-block, .card-tags span, .pro-chips span, [data-pro-chapter], button, a');
  if (!element || inNupaChrome(element)) return;
  if (hoverTimer) clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => {
    hoverTimer = null;
    const target = interactionTarget(element);
    if (target && (!interfaceContext.hover || interfaceContext.hover.targetId !== target.id)) rememberInteraction('hover', element);
  }, 80);
}

function currentRoutePath() {
  return routePathFromStatus(window.NourOS?.getStatus?.()) || interfaceContext.route || lastRoute || '';
}

function scrollContainerElement(target) {
  if (target === window || target === document || target === document.documentElement || target === document.body) {
    return document.scrollingElement || document.documentElement;
  }
  return target instanceof Element ? target : document.scrollingElement || document.documentElement;
}

function nearestVisibleFlowNode(surface) {
  const bounds = surface.getBoundingClientRect();
  const line = bounds.top + Math.min(84, Math.max(28, bounds.height * 0.22));
  return [...surface.querySelectorAll('[data-flow-node]')]
    .map((element) => ({ element, rect: element.getBoundingClientRect() }))
    .filter(({ element, rect }) => !element.closest('[hidden]') && rect.height > 1 &&
      rect.bottom > bounds.top && rect.top < bounds.bottom)
    .sort((a, b) => Math.abs(a.rect.top - line) - Math.abs(b.rect.top - line))[0]?.element || null;
}

function scrollSemanticTarget(container) {
  const flow = container.closest?.('#projectFlow');
  if (flow) {
    const surface = flow.querySelector('[data-flow-surface]:not([hidden])');
    if (surface?.dataset.flowSurface === 'steps') {
      const node = nearestVisibleFlowNode(surface);
      return node ? interactionTarget(node) : interactionTarget(surface);
    }
    if (surface?.dataset.flowSurface === 'map') {
      const target = interactionTarget(flow);
      return target ? { ...target, label: `${target.label || 'Workflow'} map` } : null;
    }
  }

  const rect = container.getBoundingClientRect?.();
  if (rect) {
    const x = Math.max(0, Math.min(innerWidth - 1, rect.left + rect.width / 2));
    const y = Math.max(0, Math.min(innerHeight - 1, rect.top + Math.min(rect.height * 0.36, 180)));
    const visible = document.elementFromPoint(x, y);
    if (visible && (visible === container || container.contains?.(visible))) {
      const target = interactionTarget(visible);
      if (target?.id) return target;
    }
  }

  const root = container.closest?.('main, #mainContent, #carouselPanel, #project, #aboutView, #contactPanel') || container;
  const target = interactionTarget(root);
  if (target?.id) return target;
  return null;
}

function scrollSurfaceLabel(container) {
  const flowSurface = container.closest?.('[data-flow-surface]') || container.querySelector?.('[data-flow-surface]:not([hidden])');
  if (flowSurface?.dataset.flowSurface === 'steps') return 'workflow steps';
  if (flowSurface?.dataset.flowSurface === 'map') return 'workflow map';
  if (container.matches?.('#mainContent, main, #carouselPanel')) return 'portfolio';
  if (container.closest?.('#aboutView')) return 'professional journey';
  if (container.closest?.('#project')) return 'project overview';
  return '';
}

function scheduleScrollCapture(event) {
  if (event?.target instanceof Element && inNupaChrome(event.target)) return;
  if (event?.target) scrollTarget = event.target;
  for (const gesture of pointerGestures.values()) gesture.scrolled = true;
  if (scrollTimer) clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    scrollTimer = null;
    const container = scrollContainerElement(scrollTarget);
    scrollTarget = null;
    const route = currentRoutePath();
    const status = window.NourOS?.getStatus?.();
    const flowSurface = container.closest?.('[data-flow-surface]');
    const map = flowSurface?.dataset.flowSurface === 'map';
    const maxY = Math.max(1, container.scrollHeight - container.clientHeight);
    const maxX = Math.max(1, container.scrollWidth - container.clientWidth);
    const target = scrollSemanticTarget(container);
    const previousTap = interfaceContext.click;
    const preserveTappedNode = map && previousTap?.targetId?.startsWith('flow-node:') &&
      previousTap.route === route && Date.now() - previousTap.at < 900;
    const semantic = preserveTappedNode
      ? { id: previousTap.targetId, label: previousTap.label, description: previousTap.description }
      : target;
    const surface = scrollSurfaceLabel(container);
    const item = {
      type: 'scroll',
      targetId: semantic?.id || null,
      label: semantic?.label || surface || status?.section || '',
      description: semantic?.description || '',
      surface,
      axis: container.scrollLeft && container.scrollTop ? 'both' :
        container.scrollLeft ? 'horizontal' : container.scrollTop ? 'vertical' : '',
      x: Math.round(container.scrollLeft || 0),
      y: Math.round(container.scrollTop || 0),
      percent: Math.round(((container.scrollTop || 0) / maxY) * 100),
      horizontalPercent: Math.round(((container.scrollLeft || 0) / maxX) * 100),
      at: Date.now(),
      route
    };
    interfaceContext.scroll = item;
    interfaceContext.activeScrollContainer = {
      id: container.id || '',
      surface,
      route,
      at: item.at
    };
    interfaceContext.recent = [item, ...interfaceContext.recent.filter((entry) =>
      entry.type !== 'scroll' && !(entry.type === 'hover' && entry.at < item.at - 10_000)
    )].slice(0, 8);
    bumpInterfaceRevision();
    sendLiveContextUpdate(false, { kind: 'scroll' });
    updatePill();
  }, 260);
}

function capturePointerStart(event) {
  if (event.isPrimary === false) {
    for (const gesture of pointerGestures.values()) gesture.multi = true;
    return;
  }
  if (event.button !== 0 || inNupaChrome(event.target)) return;
  const selection = String(window.getSelection?.()?.toString?.() || '').replace(/\s+/g, ' ').trim();
  if (pointerGestures.size) {
    for (const gesture of pointerGestures.values()) gesture.multi = true;
  }
  pointerGestures.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY,
    startX: event.clientX,
    startY: event.clientY,
    startedAt: Date.now(),
    target: event.target,
    pointerType: event.pointerType || 'mouse',
    route: currentRoutePath(),
    selectionBefore: selection,
    selectionChanged: false,
    scrolled: false,
    moved: false,
    multi: false
  });
}

function trackPointerMove(event) {
  const gesture = pointerGestures.get(event.pointerId);
  if (!gesture) return;
  gesture.x = event.clientX;
  gesture.y = event.clientY;
  const threshold = gesture.pointerType === 'touch' || gesture.pointerType === 'pen' ? 12 : 7;
  if (Math.hypot(gesture.x - gesture.startX, gesture.y - gesture.startY) > threshold) gesture.moved = true;
}

function finishPointerGesture(event) {
  const gesture = pointerGestures.get(event.pointerId);
  if (!gesture) return;
  pointerGestures.delete(event.pointerId);
  const selection = String(window.getSelection?.()?.toString?.() || '').replace(/\s+/g, ' ').trim();
  const selectionChanged = gesture.selectionChanged || (selection && selection !== gesture.selectionBefore);
  const eligible = !gesture.moved && !gesture.scrolled && !gesture.multi && !selectionChanged &&
    Date.now() - gesture.startedAt <= 1600 && gesture.route === currentRoutePath();
  if (!eligible) {
    if (completedTap?.pointerId === event.pointerId) completedTap = null;
    return;
  }
  completedTap = { pointerId: event.pointerId, pointerType: gesture.pointerType, endedAt: Date.now(), route: gesture.route };
  const tap = completedTap;
  setTimeout(() => {
    if (completedTap === tap) completedTap = null;
  }, 1200);
}

function cancelPointerGesture(event) {
  pointerGestures.delete(event.pointerId);
  if (completedTap?.pointerId === event.pointerId) completedTap = null;
}

function captureIntentionalClick(event) {
  if (inNupaChrome(event.target)) return;
  const keyboardClick = event.detail === 0 && event.isTrusted;
  const tap = completedTap;
  const pointerClick = event.detail > 0 && tap && Date.now() - tap.endedAt < 1000 &&
    tap.route === currentRoutePath();
  if (!keyboardClick && !pointerClick) return;
  if (pointerClick) completedTap = null;
  rememberInteraction('click', event.target, { input: keyboardClick ? 'keyboard' : (tap ? 'pointer' : 'unknown') });
}

  document.addEventListener('selectionchange', scheduleSelectionCapture);
  document.addEventListener('pointerover', scheduleHoverCapture, { passive: true });
  document.addEventListener('pointerdown', capturePointerStart, { capture: true, passive: true });
  document.addEventListener('pointermove', trackPointerMove, { capture: true, passive: true });
  document.addEventListener('pointerup', finishPointerGesture, { capture: true, passive: true });
  document.addEventListener('pointercancel', cancelPointerGesture, { capture: true, passive: true });
  document.addEventListener('click', captureIntentionalClick, { capture: true });
  document.addEventListener('focusin', (event) => {
    if (inNupaChrome(event.target)) return;
    const recentTouchActivation = [...pointerGestures.values()].some((gesture) =>
      gesture.pointerType === 'touch' && Date.now() - gesture.startedAt < 1000
    ) || (completedTap?.pointerType === 'touch' && Date.now() - completedTap.endedAt < 600);
    if (recentTouchActivation) return;
    rememberInteraction('focus', event.target);
  });
  document.addEventListener('scroll', scheduleScrollCapture, { capture: true, passive: true });
  addEventListener('scroll', scheduleScrollCapture, { passive: true });

function currentContextDescriptor() {
  const status = window.NourOS?.getStatus?.();
  if (!status) return { section: 'portfolio' };
  const project = status.context?.project?.open ? PROJECT_BY_ID[status.context.project.id] : null;
  const nodeId = project ? status.context?.project?.nodeId || null : null;
  const node = nodeId ? project?.flow?.nodes?.find((item) => item.id === nodeId) : null;
  const chapter = status.context?.about?.open
    ? PROFESSIONAL_CHAPTERS.find((item) => item.id === status.context.about.chapterId)
    : null;
  return {
    section: status.section || 'portfolio',
    route: routePathFromStatus(status),
    project: project ? {
      id: project.id,
      title: project.title,
      view: status.context?.project?.view || null,
      nodeId,
      nodeTitle: node?.title || null
    } : null,
    chapter: chapter ? { id: chapter.id, title: chapter.title || chapter.label || chapter.id } : null,
    presentation: state.presentation,
    interaction: interfaceContext,
    navigationSource: Date.now() <= aiNavUntil ? 'assistant' : 'visitor'
  };
}

function latestInteractionKind() {
  const latest = interfaceContext.recent[0];
  return latest?.type || 'state';
}

function queueAiRoute(route) {
  if (!route) return;
  expectedAiRoutes.push(route);
  if (expectedAiRoutesTimer) clearTimeout(expectedAiRoutesTimer);
  expectedAiRoutesTimer = setTimeout(() => { expectedAiRoutes = []; }, 5000);
}

function consumeAiRoute(route) {
  const index = expectedAiRoutes.indexOf(route);
  if (index < 0) return false;
  expectedAiRoutes.splice(0, index + 1);
  return true;
}

function interactionCarriesToRoute(item, route) {
  if (item?.type !== 'click' || !item.targetId || Date.now() - item.at > 1400) return false;
  const [kind, entityId, rest] = item.targetId.split(':');
  if (kind === 'flow-node') return route === `/projects/${entityId}/flow/${rest}`;
  if (kind === 'flow-link') {
    const destination = String(rest || '').split('->')[1];
    return Boolean(destination && route === `/projects/${entityId}/flow/${destination}`);
  }
  if (kind === 'flow') return route === `/projects/${entityId}/flow`;
  if (['project', 'project-card', 'project-hero'].includes(kind)) {
    return route === `/projects/${entityId}`;
  }
  if (['journey-tab', 'journey-chapter', 'journey-text', 'journey-chip'].includes(kind)) {
    return route.includes(entityId);
  }
  if (kind === 'section') {
    const section = entityId === 'journey' ? 'journey' : entityId;
    return route === `/${section}` || route.startsWith(`/${section}/`);
  }
  return false;
}

function canSendLive() {
  return Boolean(voice.active && voice.session && voice.socketOpen && !voice.stopping &&
    (voice.session.isWritable?.() ?? true));
}

function sendLive(method, payload) {
  if (!canSendLive() || typeof voice.session?.[method] !== 'function') return false;
  try {
    voice.session[method](payload);
    if ((payload.turnComplete === true && !payload.resumeId && !payload.typedId) || payload.audioStreamEnd === true) {
      voice.awaitingReply = true;
      updatePill();
    }
    return true;
  } catch (error) {
    voice.socketOpen = false;
    liveDiagnostic('socket_send_failed', {
      method,
      errorName: String(error?.name || '').slice(0, 64),
      errorCode: String(error?.code || '').slice(0, 64)
    });
    return false;
  }
}

function cancelVoiceRecovery() {
  if (voice.recoveryTimer) clearTimeout(voice.recoveryTimer);
  voice.recoveryTimer = null;
}

function scheduleVoiceRecovery(code, muted = false) {
  if (!transientVoiceFailure(code) || voiceAllowanceExhausted()) return false;
  if (voice.recoveryTimer || voice.active || voice.starting || voice.stopping ||
      document.hidden || navigator.onLine === false || Date.now() < voice.recoveryBlockedUntil) return false;
  voice.recoveryBlockedUntil = Date.now() + VOICE_TIMEOUTS.cooldown;
  liveDiagnostic('recovery_scheduled');
  voice.recoveryTimer = setTimeout(async () => {
    voice.recoveryTimer = null;
    if (voice.active || voice.starting || voice.stopping) return;
    if (document.hidden || navigator.onLine === false || voiceAllowanceExhausted()) {
      setState('error');
      showVoiceError(voiceErrorMessage({ code: 'DISCONNECTED' }));
      return;
    }
    liveDiagnostic('recovery_started');
    const started = await startVoice({ openPanel: false, skipMicConsent: true, recovery: true, muted });
    if (!started) liveDiagnostic('recovery_failed');
  }, VOICE_TIMEOUTS.recovery);
  setState('reconnecting');
  return true;
}

function liveDiagnostic(event, detail = {}) {
  if (!state.sessionId) return;
  const now = Date.now();
  if (event === 'context_update_sent' && voice.lastContextDiagnosticAt && now - voice.lastContextDiagnosticAt < 5000) return;
  if (event === 'selection_captured' && voice.lastSelectionDiagnosticAt && now - voice.lastSelectionDiagnosticAt < 1000) return;
  if (event === 'context_update_sent') voice.lastContextDiagnosticAt = now;
  if (event === 'selection_captured') voice.lastSelectionDiagnosticAt = now;
  try {
    const payload = {
      sessionId: state.sessionId,
      reservationId: voice.reservationId || null,
      event,
      generation: voice.generation,
      elapsedMs: voice.startedAt ? Math.max(0, Date.now() - voice.startedAt) : 0,
      ...detail
    };
    const post = (attempt = 0) => fetch(resolveApi('/api/live/diagnostic'), {
      method: 'POST',
      keepalive: true,
      headers: {
        'content-type': 'application/json',
        'x-prototype-key': state.key,
        'x-owner-token': state.owner
      },
      body: JSON.stringify(payload)
    }).then((response) => {
      if (!response.ok && attempt < 1) setTimeout(() => post(attempt + 1), 1000);
    }).catch(() => {
      if (attempt < 1) setTimeout(() => post(attempt + 1), 1000);
    });
    void post();
  } catch {}
}

function installSocketDiagnostics() {
  const Native = window.WebSocket;
  if (typeof Native !== 'function') return () => {};
  const DiagnosticSocket = class extends Native {
    constructor(...args) {
      super(...args);
      this.addEventListener('open', () => { voice.socketOpen = true; liveDiagnostic('socket_open'); });
      this.addEventListener('error', () => { voice.socketOpen = false; liveDiagnostic('socket_error'); });
      this.addEventListener('close', (event) => {
        voice.socketOpen = false;
        voice.socketCloseCode = Number(event?.code) || 1006;
        voice.socketCloseReason = String(event?.reason || '').slice(0, 120);
        liveDiagnostic('socket_close', {
          closeCode: voice.socketCloseCode,
          closeReason: voice.socketCloseReason,
          closeWasClean: Boolean(event?.wasClean)
        });
      });
    }
  };
  window.WebSocket = DiagnosticSocket;
  return () => { window.WebSocket = Native; };
}

function sendLiveContextUpdate(force = false, options = {}) {
  if (!canSendLive()) return;
  const kind = options.selection ? 'selection' : options.kind || latestInteractionKind();
  if (!force && (state.voice === 'speaking' || state.voice === 'processing' || state.voice === 'connecting')) {
    voice.contextPending = true;
    return;
  }
  if (force) voice.contextPending = false;
  if (voice.tokenPressure === 'hard' && kind === 'hover') return;
  const now = Date.now();
  if (!force && kind === 'hover' && voice.tokenPressure !== 'normal' && now - voice.lastContextSentAt < 1500) return;
  const delta = buildContextDelta({ ...currentContextDescriptor(), now });
  const text = delta.text;
  if (!text) {
    voice.lastContextRevision = interfaceContext.revision;
    return;
  }
  if (text === lastLiveContext) {
    voice.lastContextRevision = interfaceContext.revision;
    return;
  }
  const send = () => {
    liveContextTimer = null;
    if (!canSendLive()) return;
    if (!force && (state.voice === 'speaking' || state.voice === 'processing' || state.voice === 'connecting')) {
      voice.contextPending = true;
      return;
    }
    if (text === lastLiveContext) {
      voice.lastContextRevision = interfaceContext.revision;
      return;
    }
    const sent = sendLive('sendClientContent', {
      turns: { role: 'user', parts: [{ text }] },
      turnComplete: false
    });
    if (sent) {
      lastLiveContext = text;
      voice.lastContextRevision = interfaceContext.revision;
      voice.lastContextSentAt = Date.now();
      liveDiagnostic('context_update_sent', {
        kind,
        chars: text.length,
        targetId: interfaceContext.selection?.targetId || interfaceContext.hover?.targetId || null
      });
    } else {
      liveDiagnostic('context_update_failed', { kind, chars: text.length });
    }
  };
  if (liveContextTimer) clearTimeout(liveContextTimer);
  if (force) send();
  else {
    const delay = kind === 'hover' ? 260 : 180;
    liveContextTimer = setTimeout(send, delay);
  }
}

function flushLiveContextIfDirty() {
  if (!voice.active || !voice.session) return;
  if (interfaceContext.revision !== voice.lastContextRevision || voice.contextPending) sendLiveContextUpdate(true, { kind: latestInteractionKind() });
}

function renderThread({ forceScroll = false } = {}) {
  if (!els.thread) return;
  const previousTop = els.thread.scrollTop;
  const nearBottom = els.thread.scrollHeight - els.thread.scrollTop - els.thread.clientHeight < 28;
  els.thread.textContent = '';
  const visibleMessages = state.messages;
  if (!visibleMessages.length) {
    const hint = document.createElement('div');
    hint.className = 'ainour-msg system';
    const fr = state.locale === 'fr';
    hint.textContent = fr ? 'Posez une question sur le travail de Nour, sa réflexion ou cette section. Nupa peut aussi ouvrir un projet sur demande.' : 'Ask about Nour’s work, thinking, or this section. Nupa can also open a project when you ask.';
    els.thread.appendChild(hint);
  } else {
    for (const message of visibleMessages) {
      if (message.pending) {
        appendThinkingIndicator();
        continue;
      }
      if (message.role === 'system') {
        const item = document.createElement('div');
        item.className = 'ainour-msg system';
        item.textContent = message.content;
        els.thread.appendChild(item);
        continue;
      }
      const item = document.createElement('div');
      item.className = `ainour-msg ${message.role}${message.streaming ? ' streaming' : ''}`;
      const text = document.createElement('span');
      text.className = 'ainour-msg-text';
      text.textContent = message.content || '…';
      item.append(text);
      if (message.actions?.length) {
        const actions = document.createElement('div');
        actions.className = 'ainour-actions';
        for (const action of message.actions) {
          const chip = document.createElement('span');
          chip.className = 'ainour-action-chip';
          chip.textContent = actionLabel(action);
          actions.appendChild(chip);
        }
        item.appendChild(actions);
      }
      els.thread.appendChild(item);
    }
  }
  if (state.notice) appendChatNotice(state.notice);
  requestAnimationFrame(() => {
    if (!els.thread) return;
    els.thread.scrollTop = forceScroll || nearBottom ? els.thread.scrollHeight : previousTop;
  });
}

function appendThinkingIndicator() {
  const item = document.createElement('div');
  item.className = 'ainour-msg assistant ainour-thinking';
  const dots = document.createElement('span');
  dots.className = 'ainour-thinking-dots';
  dots.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < 3; index += 1) dots.appendChild(document.createElement('i'));
  const label = document.createElement('span');
  label.className = 'sr-only';
  label.lang = conversationLocale();
  label.textContent = conversationLocale() === 'fr' ? 'Nupa réfléchit…' : 'Nupa is thinking…';
  item.append(dots, label);
  els.thread.appendChild(item);
}

function appendChatNotice(notice) {
  const item = document.createElement('div');
  item.className = 'ainour-msg ainour-notice';
  item.lang = notice.locale;
  item.textContent = notice.message;
  els.thread.appendChild(item);
}

function actionLabel(action) {
  const fr = state.locale === 'fr';
  if (!action) return 'Navigation';
  if (action.type === 'openProject') return `${fr ? 'Ouverture de' : 'Opened'} ${PROJECT_BY_ID[action.projectId]?.title || action.projectId}`;
  if (action.type === 'showProjectCard') return `${fr ? 'Focus sur' : 'Focused'} ${PROJECT_BY_ID[action.projectId]?.title || action.projectId}`;
  if (action.type === 'openProjectFlow') return `${fr ? 'Ouverture du flux' : 'Opened'} ${PROJECT_BY_ID[action.projectId]?.title || action.projectId}${fr ? '' : ' flow'}`;
  if (action.type === 'openJourneyChapter') return `${fr ? 'Ouverture de' : 'Opened'} ${CHAPTER_BY_ID[action.chapterId]?.label || action.chapterId}`;
  if (action.type === 'openContact') return fr ? 'Ouverture du contact' : 'Opened contact';
  if (action.type === 'navigate') return `${fr ? 'Ouverture de' : 'Opened'} ${action.section}`;
  if (action.type === 'presentationStart') return fr ? 'Présentation commencée' : 'Started presentation';
  if (action.type === 'presentationStep') return fr ? 'Étape suivante' : 'Next step';
  if (action.type === 'presentationPause') return fr ? 'En pause' : 'Paused';
  if (action.type === 'presentationResume') return fr ? 'Reprise' : 'Resumed';
  if (action.type === 'presentationEnd') return fr ? 'Présentation terminée' : 'Ended presentation';
  if (action.type === 'highlightElement') return fr ? 'Élément mis en évidence' : 'Highlighted';
  if (action.type === 'spotlightElement') return fr ? 'Mise en lumière' : 'Spotlight';
  if (action.type === 'compareElements') return fr ? 'Comparaison' : 'Compared';
  if (action.type === 'traceWorkflow' || action.type === 'traceConnection') return fr ? 'Flux tracé' : 'Traced workflow';
  if (action.type === 'zoomToElement') return fr ? 'Zoom' : 'Zoomed';
  if (action.type === 'clearVisualEffects') return fr ? 'Effets visuels effacés' : 'Cleared visuals';
  if (action.type === 'receptionistFlow') return action.workflow === 'manage'
    ? (fr ? 'Ouvrir les rendez-vous' : 'Open appointments')
    : action.workflow === 'booking' ? (fr ? 'Préparer une rencontre' : 'Prepare a meeting')
      : (fr ? 'Préparer une demande' : 'Prepare an inquiry');
  if (action.type === 'receptionistAvailability') return fr ? 'Afficher les disponibilités vérifiées' : 'Show verified availability';
  if (action.type === 'receptionistSlotSelection') return fr ? 'Sélectionner cette heure vérifiée' : 'Select this verified time';
  if (action.type === 'receptionistDismiss') return fr ? 'Fermer le brouillon de réception' : 'Dismiss receptionist draft';
  return action.route || action.type;
}

async function createSession() {
  receptionistUi?.dismiss();
  const data = await api('/api/session', { method: 'POST', body: JSON.stringify({ locale: state.locale, consent: consentPayload() }) });
  state.sessionId = data.session.id;
  state.sessionConsentRequired = false;
  localStorage.setItem(STORE.session, state.sessionId);
  state.messages = [];
  state.conversationLocale = null;
  clearChatNotice();
  renderThread();
}

async function loadSession({ consentIntent = 'panel' } = {}) {
  if (!state.sessionId) return createSession();
  try {
    const data = await api(`/api/session/${encodeURIComponent(state.sessionId)}`);
    state.messages = (data.session.messages || []).map((message) => ({
      role: message.role,
      content: message.content,
      actions: message.meta?.actions || []
    }));
    const latestUser = data.session.messages?.findLast((message) => message.role === 'user');
    state.conversationLocale = latestUser ? resolveConversationLocale({
      message: latestUser?.content || '',
      server: latestUser.locale || data.session.locale,
      previous: state.locale
    }) : null;
    clearChatNotice();
    renderThread();
    state.sessionConsentRequired = false;
    return true;
  } catch (error) {
    if (error.code === 'CONSENT_REQUIRED') {
      state.sessionConsentRequired = true;
      showConsent(consentIntent);
      return false;
    }
    if (String(error.message).includes('not found') || String(error.message).includes('expired')) {
      localStorage.removeItem(STORE.session);
      state.sessionId = null;
      await createSession();
      return true;
    }
    throw error;
  }
}

let pendingInit;
function init(options) {
  pendingInit ??= initializeSession(options).finally(() => { pendingInit = null; });
  return pendingInit;
}

async function initializeSession({ silent = false, consentIntent = silent ? 'explore' : 'panel' } = {}) {
  if (!state.consent) {
    showConsent('panel');
    return false;
  }
  if (!PUBLIC_ACCESS && !state.key) {
    showGate();
    return false;
  }
  try {
    await ensureOwner();
    state.meta = await api('/api/meta');
    const loaded = await loadSession({ consentIntent });
    if (loaded === false) return false;
    showBody();
    receptionistUi?.restore();
    state.ready = true;
    voice.allowance = state.meta.voiceAllowance;
    state.initError = null;
    updateAvailability();
    setState('idle');
    updateContext();
    startExploreIntroIfNeeded();
    return true;
  } catch (error) {
    if (String(error.message).includes('unauthorized')) return false;
    if (silent) {
      notify(friendlyAiMessage(error));
      return false;
    }
    showServiceError(error);
    return false;
  }
}

function showServiceError(error) {
  state.initError = error;
  updateAvailability();
  els.gate.hidden = true;
  els.consent.hidden = true;
  els.body.hidden = false;
  showChatNotice(friendlyAiMessage(error));
  setState('idle');
  updatePill();
  clampPanel();
}

function notify(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove('show'), 3800);
}

function openExplore() {
  state.exploreRequested = true;
  if (!state.consent) {
    showConsent('explore');
    return;
  }
  void prepareExploreTour();
}

function showTourPanel() {
  if (!els.tour) return;
  updateLegalCopy();
  els.panel.hidden = true;
  els.consent.hidden = true;
  els.gate.hidden = true;
  els.body.hidden = true;
  els.tour.hidden = false;
  els.tourError.textContent = '';
  updatePill();
  setTimeout(() => els.tourStart?.focus({ preventScroll: true }), 40);
}

function hideTourPanel() {
  if (els.tour) els.tour.hidden = true;
}

async function prepareExploreTour() {
  state.consentIntent = 'panel';
  state.exploreIntroStarted = true;
  if (!PUBLIC_ACCESS && !state.key) {
    await openPanel();
    return;
  }
  const ready = await init({ silent: true });
  state.exploreRequested = false;
  if (!ready) return;
  showTourPanel();
}

async function startVoiceTour() {
  if (!els.tourStart) return;
  els.tourError.textContent = '';
  sessionStorage.setItem(MIC_CONSENT_STORE, '1');
  hideTourPanel();
  try { await window.NourOS?.navigateTo?.('home'); } catch {}
  const started = await startVoice({ openPanel: false, skipMicConsent: true, tour: true });
  if (started) return;
  showTourPanel();
  els.tourError.textContent = state.voiceError || (state.locale === 'fr'
    ? 'La visite vocale n’a pas pu démarrer. Autorisez le microphone ou utilisez le clavardage texte.'
    : 'The voice tour could not start. Allow microphone access or use text chat.');
}

function startExploreIntroIfNeeded() {
  if (!state.exploreRequested || state.exploreIntroStarted || !state.ready || state.busy || state.submitting) return;
  state.exploreRequested = false;
  state.exploreIntroStarted = true;
  if (state.messages.length) return;
  void startExploreIntro();
}

async function startExploreIntro() {
  const prompt = state.locale === 'fr'
    ? "Commence comme une personne, pas comme un présentateur. Présente-toi en une phrase, puis pose une vraie question sur ce qui amène la personne dans le portfolio de Nour. N’énumère pas les fonctionnalités, n’explique pas l’interface et ne mentionne pas que l’expérience est en direct, interactive ou personnalisée. Ne commence pas encore à présenter."
    : "Start like a person, not a presenter. Introduce yourself in one sentence, then ask one genuine question about what brought the person to Nour's portfolio. Do not list features, explain the interface, or mention that the experience is live, interactive or personalized. Do not start presenting yet.";
  await sendMessage(null, { message: prompt, showUser: false, pausePresentation: false });
}

async function submitDraft(event) {
  event?.preventDefault();
  if (!els.input.value.trim() || state.busy || state.submitting || state.resetting) return;
  if (!state.consent) {
    showConsent('message');
    return;
  }
  state.submitting = true;
  updatePill();
  try {
    if (!voiceIsActive() && !voice.stopping) await openPanel({ focus: false });
    if (state.ready) await sendMessage();
  } finally {
    state.submitting = false;
    updatePill();
  }
}

async function sendMessage(event, options = {}) {
  event?.preventDefault?.();
  if (state.busy || !state.ready) return;
  const draft = options.message === undefined ? els.input.value : null;
  const message = String(options.message ?? draft).trim();
  if (!message) return;
  const showUser = options.showUser !== false;
  const locale = showUser ? resolveConversationLocale({ message, previous: conversationLocale() }) : state.locale;
  if (showUser && isReceptionistDismissal(message)) receptionistUi?.dismiss();
  if (showUser && (voice.starting || voice.stopping || voice.recoveryTimer)) {
    showChatNotice(friendlyAiMessage({ code: 'VOICE_TURN_BUSY' }, locale));
    return;
  }
  state.conversationLocale = locale;
  if (Date.now() < state.aiPausedUntil) {
    updateAvailability();
    showChatNotice(friendlyAiMessage(state.aiPauseError));
    return;
  }
  clearChatNotice();
  if (options.pausePresentation !== false && state.presentation.active && !state.presentation.paused) {
    state.presentation = { ...state.presentation, paused: true };
    cancelPresentationContinuation();
    liveDiagnostic('presentation_pause', { reason: 'text_message', voiceState: state.voice });
    window.NourOS?.applyPresentationAction?.({ type: 'presentationPause' });
  }
  state.busy = true;
  updatePill();
  const userMessage = showUser ? { role: 'user', content: message } : null;
  if (userMessage) state.messages.push(userMessage);
  const pendingReply = { role: 'assistant', pending: true };
  state.messages.push(pendingReply);
  renderThread({ forceScroll: true });
  let sent = false;
  const navigationEpoch = interfaceNavigationRevision;
  const sessionBeforeRequest = state.sessionId;
  const attempt = state.retryChat?.sessionId === sessionBeforeRequest && state.retryChat?.message === message && showUser
    ? state.retryChat : { sessionId: sessionBeforeRequest, message, id: randomId(12), navigationEpoch };
  if (showUser) state.retryChat = attempt;
  const cancellation = new AbortController();
  const liveTyped = voice.active && voice.typedTurns && showUser;
  state.chatCancel = cancellation;
  updatePill();
  try {
    const context = portfolioContext();
    const httpAbort = new AbortController();
    const data = liveTyped ? await submitLiveText(attempt, locale, cancellation.signal) : await boundedVoiceOperation(cancellation.signal, 48_000, 'CHAT_TIMEOUT', () => api('/api/chat', {
      method: 'POST',
      headers: { accept: 'application/x-ndjson' },
      signal: httpAbort.signal,
      onDelta: (text) => {
        if (httpAbort.signal.aborted || cancellation.signal.aborted) return;
        pendingReply.pending = false;
        pendingReply.streaming = true;
        pendingReply.content = (pendingReply.content || '') + text;
        renderThread();
      },
      body: JSON.stringify({
        sessionId: state.sessionId,
        message,
        locale,
        clientMessageId: attempt.id,
        portfolioContext: context
      })
    })).finally(() => httpAbort.abort());
    state.chatCancel = null;
    sent = true;
    if (state.retryChat === attempt) state.retryChat = null;
    if (draft !== null && els.input.value === draft) {
      els.input.value = '';
      resizeComposer();
    }
    state.sessionId = data.sessionId;
    localStorage.setItem(STORE.session, state.sessionId);
    if (data.locale === 'en' || data.locale === 'fr') state.conversationLocale = data.locale;
    Object.assign(pendingReply, { pending: false, streaming: false, content: data.reply, actions: [] });
    renderThread();
    const visual = attempt.navigationEpoch === interfaceNavigationRevision && !data.replayed && data.actions?.length ? await runActions(data.actions) : null;
    if (visual?.ok) pendingReply.actions = data.actions;
    clearChatStatus();
    if (visual && !visual.ok && !visual.cancelled) showChatNotice(locale === 'fr'
      ? 'L’action visuelle n’a pas pu être affichée.' : 'The visual action could not be shown.');
    if (state.meta?.flags) state.meta.flags.text_enabled = true;
    renderThread();
    if (els.panel.hidden) {
      state.unread = true;
      updatePill();
    }
  } catch (error) {
    state.messages = state.messages.filter((item) => item !== pendingReply && (sent || (liveTyped && attempt.liveAccepted) || item !== userMessage));
    if (cancellation?.signal.aborted) {
      if (liveTyped && state.retryChat === attempt) state.retryChat = null;
      renderThread();
      showChatNotice(locale === 'fr' ? 'Réponse arrêtée. Votre brouillon est conservé.' : 'Response stopped. Your draft is still here.');
      return;
    }
    if (error?.code === 'CONSENT_REQUIRED') {
      state.sessionConsentRequired = true;
      renderThread();
      showConsent();
      return;
    }
    if (error?.code === 'NOT_FOUND') {
      state.sessionId = null;
      localStorage.removeItem(STORE.session);
      try {
        await createSession();
        state.conversationLocale = locale;
        showChatNotice(locale === 'fr'
          ? 'Votre session Nupa a expiré. Une nouvelle session est prête; envoyez votre message de nouveau.'
          : 'Your Nupa session expired. A new session is ready; send your message again.');
      } catch (sessionError) {
        state.conversationLocale = locale;
        pauseAi(sessionError);
        showChatNotice(friendlyAiMessage(sessionError, locale));
      }
      updateAvailability();
      return;
    }
    pauseAi(error);
    showChatNotice(friendlyAiMessage(error));
  } finally {
    state.chatCancel = null;
    state.busy = false;
    updatePill();
  }
}

async function submitLiveText(attempt, locale, signal) {
  const unavailable = (code) => Object.assign(new Error(code), { code, status: 409 });
  if (!canSendLive() || voice.userSpeaking || voice.responseInFlight || voice.awaitingReply || voice.sources.length) {
    throw unavailable('VOICE_TURN_BUSY');
  }
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  const abortTyped = () => {
    try { voice.session?.cancelTypedTurn?.(attempt.id); } catch {}
    if (voice.active) cancelVoiceOutput('typed_turn_cancelled');
  };
  const pending = { id: attempt.id, navigationRevision: attempt.navigationEpoch, resolve, attempt };
  voice.pendingTyped = pending;
  signal?.addEventListener('abort', abortTyped, { once: true });
  const combined = combineAbortSignals(signal, voice.lifecycle?.signal);
  try {
    const result = await boundedVoiceOperation(combined.signal, 125_000, 'VOICE_RESPONSE_TIMEOUT', () => {
      if (!sendLive('sendClientContent', { turns: attempt.message, turnComplete: true, typedId: attempt.id })) throw unavailable('NETWORK_ERROR');
      return promise;
    });
    if (result.typedStatus !== 'completed') throw unavailable(result.typedStatus === 'interrupted' ? 'VOICE_TURN_INTERRUPTED'
      : result.typedStatus === 'unavailable' ? 'UNAVAILABLE' : 'VOICE_TURN_BUSY');
    return { sessionId: attempt.sessionId, locale, reply: result.reply, actions: [] };
  } finally {
    combined.dispose();
    signal?.removeEventListener('abort', abortTyped);
    if (voice.pendingTyped === pending) voice.pendingTyped = null;
  }
}

function combineAbortSignals(...signals) {
  const usable = signals.filter(Boolean);
  if (usable.length <= 1) return { signal: usable[0], dispose() {} };
  const controller = new AbortController();
  const listeners = [];
  for (const signal of usable) {
    if (signal.aborted) { controller.abort(); break; }
    const abort = () => controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    listeners.push([signal, abort]);
  }
  return { signal: controller.signal, dispose() {
    for (const [signal, abort] of listeners) signal.removeEventListener('abort', abort);
  } };
}

const VISUAL_ACTIONS = new Set([
  'navigateToElement', 'highlightElement', 'spotlightElement', 'hoverElement',
  'expandElement', 'collapseElement', 'pointToElement', 'traceConnection',
  'traceWorkflow', 'scrollToElement', 'zoomToElement', 'resetZoom',
  'compareElements', 'clearVisualEffects'
]);

async function runActions(actions) {
  const all = (actions || []).filter(Boolean);
  const openedReceptionist = [];
  let receptionistFailed = false;
  const receptionistTypes = new Set(['receptionistFlow', 'receptionistAvailability', 'receptionistSlotSelection', 'receptionistDismiss']);
  for (const action of all.filter((item) => receptionistTypes.has(item.type))) {
    let applied = false;
    if (action.type === 'receptionistFlow' && ['inquiry', 'booking', 'manage'].includes(action.workflow)) {
      applied = action.startRecovery
        ? receptionistUi?.startRecovery() === true
        : receptionistUi?.open(action.workflow, { prefill: action.prefill }) === true;
    } else if (action.type === 'receptionistAvailability') {
      applied = receptionistUi?.showAvailability(action) === true;
    } else if (action.type === 'receptionistSlotSelection') {
      applied = receptionistUi?.selectMeetingSlot(action) === true;
    } else if (action.type === 'receptionistDismiss') {
      applied = receptionistUi?.dismiss() === true;
    }
    if (applied) {
      openedReceptionist.push(action);
      if (action.type !== 'receptionistDismiss') await openPanel({ focus: false });
    }
    else receptionistFailed = true;
  }
  const list = all.filter((item) => !receptionistTypes.has(item.type));
  if (!list.length) return { ok: !receptionistFailed, applied: openedReceptionist, failed: receptionistFailed };
  const applied = [...openedReceptionist];
  let failed = receptionistFailed;
  let cancelled = false;
  const runEpoch = aiActionEpoch;
  const status = window.NourOS;
  if (!status) return { ok: false, applied: [], error: 'INTERFACE_UNAVAILABLE' };
  const waitForTarget = async (targetId) => {
    if (!targetId || typeof status.waitForPresentationTarget !== 'function') { await nextFrame(); return true; }
    return status.waitForPresentationTarget(targetId);
  };
  for (let index = 0; index < list.length; index++) {
    if (runEpoch !== aiActionEpoch) { cancelled = true; break; }
    const action = list[index];
    if (action.type === 'receptionistFlow') {
      receptionistUi?.open(action.workflow);
      applied.push(action);
      continue;
    }
    if (action.type === 'presentationTourStart') {
      const started = await startPortfolioPresentation(action.scope || 'all', { toolInitiated: action.toolInitiated === true });
      if (!started) failed = true;
      else applied.push(action);
      continue;
    }
    if (action.type === 'presentationStart' || action.type === 'presentationStep') {
      if (action.type === 'presentationStart') voice.portfolioTour = null;
      if (action.type === 'presentationStep'
        && state.presentation.active
        && action.projectId === state.presentation.projectId
        && Number(action.stepIndex) > 0
        && Number(action.stepIndex) <= state.presentation.stepIndex) {
        applied.push({ ...action, skipped: true, reason: 'stale_step' });
        continue;
      }
      state.presentation = {
        active: true,
        projectId: action.projectId || state.presentation.projectId || null,
        nodeId: action.nodeId || action.startNodeId || null,
        paused: action.type === 'presentationStep' ? state.presentation.paused : false,
        stepIndex: Number(action.stepIndex) || 0,
        totalSteps: Number(action.totalSteps) || state.presentation.totalSteps || 0,
        label: action.label || state.presentation.label || ''
      };
      await status.applyPresentationAction?.(action);
      if (action.type === 'presentationStart') beginNarrationCues(action.projectId || null, action.nodeId || action.startNodeId || null, 0);
      else beginNarrationCues(action.projectId || null, action.nodeId || null, Number(action.stepIndex) || 0);
      sendLiveContextUpdate(false, { kind: 'presentation' });
      applied.push(action);
      continue;
    }
    if (action.type === 'presentationPause') { state.presentation = { ...state.presentation, paused: true }; liveDiagnostic('presentation_pause', { reason: 'presentation_tool', voiceState: state.voice }); await status.applyPresentationAction?.(action); applied.push(action); continue; }
    if (action.type === 'presentationResume') { state.presentation = { ...state.presentation, paused: false }; liveDiagnostic('presentation_resume', { reason: 'presentation_tool', voiceState: state.voice }); await status.applyPresentationAction?.(action); applied.push(action); continue; }
    if (action.type === 'presentationEnd') {
      clearVisualTimers();
      voice.autoPresentation = false;
      voice.autoFinalPending = false;
      voice.autoStartedAt = 0;
      state.presentation = { active: false, projectId: null, nodeId: null, paused: false, stepIndex: 0, totalSteps: 0, label: '' };
      voice.narrationSegment = null;
      voice.portfolioTour = null;
      await status.applyPresentationAction?.(action);
      sendLiveContextUpdate(true, { kind: 'presentation' });
      applied.push(action);
      continue;
    }
    if (VISUAL_ACTIONS.has(action.type)) {
      if (action.navigationRoute) queueAiRoute(action.navigationRoute);
      aiNavUntil = Date.now() + 5000;
      const result = await status.applyPresentationAction?.(action);
      if (result?.ok === false || result?.ok === undefined) failed = true;
      applied.push({ ...action, result });
      continue;
    }
    aiNavUntil = Date.now() + 4000;
    if (action.route) queueAiRoute(action.route);
    try {
      if (action.type === 'navigate') { await status.navigateTo(action.section); applied.push(action); }
      else if (action.type === 'showProjectCard') { await status.showProjectCard(action.projectId); applied.push(action); }
      else if (action.type === 'openProject') { await status.openProject(action.projectId); applied.push(action); }
      else if (action.type === 'openProjectFlow') {
        await status.openProjectFlow(action.projectId, action.nodeId || null);
        applied.push(action);
        if (state.presentation.active) state.presentation.nodeId = action.nodeId || null;
      } else if (action.type === 'openJourneyChapter') { await status.openJourneyChapter(action.chapterId); applied.push(action); }
      else if (action.type === 'openContact') { await status.openContact(); applied.push(action); }
      if (action.waitForTarget && !(await waitForTarget(action.waitForTarget))) failed = true;
    } catch (error) {
      failed = true;
      if (String(error?.code || error?.message || '').includes('BUSY')) {
        await nextFrame();
        try {
          if (action.type === 'openProject') { await status.openProject(action.projectId); applied.push(action); failed = false; }
          if (action.type === 'openProjectFlow') { await status.openProjectFlow(action.projectId, action.nodeId || null); applied.push(action); failed = false; }
          if (action.waitForTarget) await waitForTarget(action.waitForTarget);
        } catch {}
      }
    }
    if (index < list.length - 1) await nextFrame();
  }
  aiNavUntil = Date.now() + 3000;
  updateContext();
  sendLiveContextUpdate(false, { kind: 'route' });
  if (!voiceIsActive() && !voice.stopping) setState('idle');
  updatePill();
  return { ok: !failed && !cancelled, cancelled, applied, failed };
}

let interfaceNavigationRevision = 0;

function onNourState(status) {
  const nextRoute = routePathFromStatus(status) || lastRoute;
  const routeChanged = Boolean(nextRoute && nextRoute !== lastRoute);
  const recentVisitorNavigation = Boolean(routeChanged && interfaceContext.click &&
    Date.now() - interfaceContext.click.at < 1400 && interfaceContext.click.route !== nextRoute);
  const aiNavigation = routeChanged
    ? (!recentVisitorNavigation && (consumeAiRoute(nextRoute) || Date.now() <= aiNavUntil))
    : false;
  if (routeChanged) {
    interfaceNavigationRevision++;
    const carriedClick = interactionCarriesToRoute(interfaceContext.click, nextRoute)
      ? { ...interfaceContext.click, route: nextRoute }
      : null;
    clearSelectionContext();
    clearInteractionContext();
    interfaceContext.route = nextRoute;
    if (carriedClick) {
      interfaceContext.click = carriedClick;
      interfaceContext.recent = [carriedClick];
    }
    bumpInterfaceRevision();
  }
  if (routeChanged && !aiNavigation) {
    expectedAiRoutes = [];
    aiActionEpoch += 1;
    cancelPresentationContinuation();
    voice.presentationActionPending = false;
    voice.autoPresentation = false;
    voice.autoFinalPending = false;
    voice.autoStartedAt = 0;
    clearVisualTimers();
    if (state.presentation.active) {
      if (voice.portfolioTour) {
        state.presentation = { ...state.presentation, paused: true };
        window.NourOS?.cancelPresentationActions?.();
        window.NourOS?.applyPresentationAction?.({ type: 'presentationPause' });
        liveDiagnostic('presentation_pause', { reason: 'manual_navigation', voiceState: state.voice });
      } else {
        state.presentation = { active: false, projectId: null, nodeId: null, paused: false, stepIndex: 0, totalSteps: 0, label: '' };
        window.NourOS?.cancelPresentationActions?.();
        window.NourOS?.applyPresentationAction?.({ type: 'presentationEnd' });
      }
      updatePill();
    }
  }
  updateContext();
  updatePill();
  if (routeChanged) sendLiveContextUpdate(true, { kind: 'route' });
  lastRoute = nextRoute;
}

async function handlePresentationControl(action) {
  if (!state.presentation.active && action !== 'end') return;
  const status = window.NourOS;
  if (!status) return;
  if (action === 'pause') {
    clearVisualTimers();
    voice.autoPresentation = false;
    voice.autoStartedAt = 0;
    state.presentation = { ...state.presentation, paused: true };
    voice.resumeGraceUntil = 0;
    cancelPresentationContinuation();
    voice.presentationActionPending = false;
    liveDiagnostic('presentation_pause', { reason: 'user_control', voiceState: state.voice });
    if (voice.active) cancelVoiceOutput('presentation_pause_user');
    await status.applyPresentationAction?.({ type: 'presentationPause' });
    updatePill();
    return;
  }
  if (action === 'resume') {
    if (voice.portfolioTour) {
      const current = voice.portfolioTour.steps[voice.portfolioTour.index];
      const navigation = portfolioSurfaceNavigation(current);
      if (navigation) {
        const prepared = await runActions([navigation]);
        if (!prepared.ok || voice.portfolioTour?.steps[voice.portfolioTour.index] !== current) {
          showChatNotice(state.locale === 'fr' ? 'La présentation n’a pas pu retrouver cette section.' : 'The presentation could not reopen the current section.');
          return;
        }
      }
    }
    state.presentation = { ...state.presentation, paused: false };
    liveDiagnostic('presentation_resume', { reason: 'user_control', voiceState: state.voice });
    voice.autoPresentation = true;
    voice.autoFinalPending = false;
    voice.resumeGraceUntil = Date.now() + 8000;
    await status.applyPresentationAction?.({ type: 'presentationResume' });
    updatePill();
    requestPresentationResume();
    return;
  }
  if (action === 'end') {
    if (voice.active && (voice.autoPresentation || voice.autonomousTurn)) cancelVoiceOutput('presentation_end_user');
    clearVisualTimers();
    voice.resumeGraceUntil = 0;
    voice.autoPresentation = false;
    voice.autoFinalPending = false;
    voice.portfolioTour = null;
    voice.autoStartedAt = 0;
    state.presentation = { active: false, projectId: null, nodeId: null, paused: false, stepIndex: 0, totalSteps: 0, label: '' };
    aiActionEpoch += 1;
    cancelPresentationContinuation();
    voice.presentationActionPending = false;
    await status.applyPresentationAction?.({ type: 'presentationEnd' });
    status.cancelPresentationActions?.();
    updatePill();
    return;
  }
}

function portfolioSurfaceNavigation(step) {
  if (!step) return null;
  if (step.projectId) return { type: 'openProject', projectId: step.projectId,
    route: `/projects/${step.projectId}`, waitForTarget: `project:${step.projectId}` };
  if (step.id.startsWith('journey:')) {
    const chapterId = step.id.slice('journey:'.length);
    return { type: 'openJourneyChapter', chapterId, route: `/journey/${chapterId}`,
      waitForTarget: `journey-chapter:${chapterId}` };
  }
  if (step.id.startsWith('brain:')) return { type: 'navigate', section: 'brain', route: '/me/brain', waitForTarget: step.targetId };
  if (step.id === 'selected-work') return { type: 'navigate', section: 'projects', route: '/projects', waitForTarget: step.targetId };
  if (step.id.startsWith('me:')) return { type: 'navigate', section: 'me', route: '/me', waitForTarget: step.targetId };
  return step.navigation || null;
}

function applyLocale() {
  const fr = state.locale === 'fr';
  updateLegalCopy();
  updateStaticCopy();
  if (els.input) els.input.placeholder = fr ? 'Posez une question à Nupa…' : 'Ask Nupa anything…';
  document.documentElement.dataset.ainourLocale = state.locale;
  updateAvailability();
  updateVoiceAllowance();
  receptionistUi?.refresh();
  document.dispatchEvent(new CustomEvent('ainour:locale', { detail: { locale: state.locale } }));
  document.dispatchEvent(new CustomEvent('site:locale-change', { detail: { locale: state.locale } }));
}

function updateStaticCopy() {
  const fr = state.locale === 'fr';
  els.pill?.setAttribute('aria-label', fr ? 'Assistant Nupa' : 'Nupa');
  els.panel?.setAttribute('aria-label', fr ? 'Assistant Nupa' : 'Nupa companion');
  els.pillResume.querySelector('span').textContent = fr ? 'En pause' : 'Paused';
  els.pillEnd.querySelector('span').textContent = fr ? 'Terminer' : 'End';
  const move = els.panel.querySelector('[data-move-handle]');
  const resize = els.panel.querySelector('[data-resize-handle]');
  move.setAttribute('aria-label', fr ? 'Déplacer la conversation avec les flèches' : 'Move conversation with arrow keys');
  move.title = fr ? 'Glisser pour déplacer' : 'Drag to move';
  resize.setAttribute('aria-label', fr ? 'Redimensionner la conversation avec les flèches' : 'Resize conversation with arrow keys');
  resize.title = fr ? 'Glisser pour redimensionner' : 'Drag to resize';
  const minimize = els.panel?.querySelector('[data-ainour="minimize"]');
  if (minimize) {
    minimize.setAttribute('aria-label', fr ? 'Réduire le clavardage' : 'Collapse chat');
    minimize.setAttribute('title', fr ? 'Réduire le clavardage' : 'Collapse chat');
  }
  if (els.reset) {
    const label = fr ? 'Nouvelle conversation' : 'New conversation';
    els.reset.setAttribute('aria-label', label);
    els.reset.title = label;
  }
  if (els.gateCopy) els.gateCopy.textContent = fr
    ? 'Entrez votre clé d’accès à la bêta privée pour parler avec Nupa. La clé est validée par Nupa et reste dans cet onglet; la clé Gemini permanente ne parvient jamais au navigateur.'
    : 'Enter your private-beta access key to talk with Nupa. The key is validated by Nupa and stays in this tab; the permanent Gemini key never reaches the browser.';
  if (els.gateInput) {
    els.gateInput.placeholder = fr ? 'Clé d’accès à la bêta privée' : 'Private-beta access key';
    els.gateInput.setAttribute('aria-label', fr ? 'Clé d’accès à la bêta privée' : 'Private-beta access key');
  }
  if (els.gateSubmit) els.gateSubmit.textContent = fr ? 'Ouvrir' : 'Open';
  if (els.input) els.input.setAttribute('aria-label', fr ? 'Message à Nupa' : 'Message Nupa');
  els.send?.setAttribute('aria-label', fr ? 'Envoyer le message' : 'Send message');
  els.send?.setAttribute('title', fr ? 'Envoyer' : 'Send');
  els.panel?.querySelectorAll('.ainour-legal-links a[href="/terms/"]').forEach((link) => { link.textContent = fr ? 'Conditions d’utilisation' : 'Terms of Use'; });
  els.panel?.querySelectorAll('.ainour-legal-links a[href="/privacy/"]').forEach((link) => { link.textContent = fr ? 'Politique de confidentialité' : 'Privacy Policy'; });
}

async function resetSession() {
  if (state.busy || state.submitting || state.resetting || voice.stopping || receptionistUi?.isBusy()) return;
  state.resetting = true;
  updatePill();
  try {
    receptionistUi?.dismiss();
    if (voiceIsActive()) await endLiveSession();
    localStorage.removeItem(STORE.session);
    state.sessionId = null;
    state.sessionConsentRequired = false;
    state.messages = [];
    state.conversationLocale = null;
    state.unread = false;
    els.input.value = '';
    resizeComposer();
    clearChatNotice();
    renderThread();
    if (state.ready) await createSession();
  } catch (error) {
    state.ready = false;
    showChatNotice(friendlyAiMessage(error));
  } finally {
    state.resetting = false;
    updatePill();
  }
}

/* ---------- voice ---------- */

function base64FromInt16(samples) {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  samples.forEach((sample, index) => view.setInt16(index * 2, sample, true));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function resampleTo16k(float32, sourceRate) {
  const ratio = sourceRate / MIC_TARGET_RATE;
  const length = Math.floor(float32.length / ratio);
  const output = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const position = i * ratio;
    const lower = Math.floor(position);
    const upper = Math.min(float32.length - 1, lower + 1);
    const fraction = position - lower;
    const sample = (float32[lower] || 0) * (1 - fraction) + (float32[upper] || 0) * fraction;
    output[i] = Math.max(-1, Math.min(1, sample)) * 0x7fff;
  }
  return output;
}

function base64ToInt16(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const usable = bytes.byteLength - (bytes.byteLength % 2);
  return new Int16Array(bytes.buffer, 0, usable / 2);
}

function parseAudioFormat(mimeType) {
  const params = {};
  for (const part of String(mimeType || '').split(';').slice(1)) {
    const [key, value] = part.trim().split('=');
    if (key && value) params[key.toLowerCase()] = value;
  }
  return {
    sampleRate: Math.max(8000, Math.min(96000, Number(params.rate) || 24000)),
    channels: Math.max(1, Math.min(2, Number(params.channels) || 1))
  };
}

function stopPlayback(fadeMs = 30, reason = 'unspecified') {
  for (const timer of voice.deliveryTimers || []) clearTimeout(timer);
  voice.deliveryTimers?.clear();
  const context = voice.outputContext;
  const now = context?.currentTime || 0;
  const fade = Math.max(0, fadeMs) / 1000;
  const entries = voice.sources.slice();
  if (entries.length) {
    voice.playbackCancelled = true;
    liveDiagnostic('playback_cancelled', {
      reason,
      sources: entries.length,
      fadeMs,
      voiceState: state.voice,
      presentationActive: state.presentation.active,
      presentationPaused: state.presentation.paused,
      elapsedMs: voice.playbackStartedAt ? Date.now() - voice.playbackStartedAt : null,
      level: Math.round(voice.lastLevel || 0)
    });
  }
  voice.sources = [];
  for (const entry of entries) {
    const { source, gain } = entry;
    try {
      if (gain && fade > 0) {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + fade);
      } else if (gain) {
        gain.gain.setValueAtTime(0, now);
      }
    } catch {}
    try { source.stop(now + fade); } catch {}
  }
  voice.nextPlayTime = 0;
  voice.playbackStarted = false;
  voice.playbackLead = PLAYBACK_MIN_LEAD;
  voice.chunksSinceUnderrun = 0;
  updatePill();
}

function acknowledgePlayedSegment(id) {
  const context = voice.outputContext;
  if (!context || !voice.responseInFlightAudio || voice.deliveryHadError || !/^[a-f0-9-]{36}$/.test(id || '')) return;
  const generation = voice.generation;
  const epoch = voice.responseFence.epoch;
  const end = voice.nextPlayTime;
  const deadline = performance.now() + 45_000;
  const timers = voice.deliveryTimers;
  const poll = () => {
    if (generation !== voice.generation || epoch !== voice.responseFence.epoch || !canSendLive() || performance.now() > deadline) return;
    if (context.state === 'running' && context.currentTime >= end) {
      try { voice.session.sendDelivery(id); } catch {}
      return;
    }
    const timer = setTimeout(() => { timers.delete(timer); poll(); }, 100);
    timers.add(timer);
  };
  poll();
}

function cancelVoiceOutput(reason, providerBoundary = false) {
  voice.responseFence?.cancel(providerBoundary || Boolean(voice.responseInFlight || voice.awaitingReply));
  voice.awaitingReply = false;
  aiActionEpoch++;
  clearVisualTimers();
  cancelPresentationContinuation();
  window.NourOS?.cancelPresentationActions?.();
  stopPlayback(30, reason);
}

function playAudio(base64, mimeType) {
  const context = voice.outputContext;
  const generation = voice.generation;
  const responseEpoch = voice.responseFence?.epoch;
  const gateway = voice.gateway ? voice.session : null;
  if (!context) {
    voice.deliveryHadError = true;
    gateway?.notePlaybackError();
    return;
  }
  if (context.state === 'suspended') {
    context.resume().then(() => {
      if (context.state === 'running') gateway?.notePlaybackRunning();
    }).catch(() => gateway?.notePlaybackError());
  }
  const format = parseAudioFormat(mimeType);
  const pcm = base64ToInt16(base64);
  const frames = Math.floor(pcm.length / format.channels);
  if (!frames) {
    voice.deliveryHadError = true;
    gateway?.notePlaybackError();
    return;
  }
  const buffer = context.createBuffer(format.channels, frames, format.sampleRate);
  for (let channelIndex = 0; channelIndex < format.channels; channelIndex++) {
    const channel = buffer.getChannelData(channelIndex);
    for (let frame = 0; frame < frames; frame++) {
      channel[frame] = pcm[frame * format.channels + channelIndex] / 0x8000;
    }
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  const gain = context.createGain();
  source.connect(gain);
  gain.connect(context.destination);
  const now = context.currentTime;
  const first = !voice.playbackStarted;
  let start = voice.nextPlayTime;
  let gap = false;
  if (first || start < now + 0.005) {
    if (!first && start < now) {
      voice.playbackUnderruns += 1;
      voice.playbackLead = Math.min(PLAYBACK_MAX_LEAD, voice.playbackLead + PLAYBACK_LEAD_STEP);
      voice.chunksSinceUnderrun = 0;
    }
    start = now + voice.playbackLead;
    gap = true;
    voice.playbackStarted = true;
  } else {
    voice.chunksSinceUnderrun += 1;
    if (voice.chunksSinceUnderrun > 25) {
      voice.playbackLead = Math.max(PLAYBACK_MIN_LEAD, voice.playbackLead - 0.005);
      voice.chunksSinceUnderrun = 0;
    }
  }
  if (gap) {
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(1, start + 0.008);
  } else {
    gain.gain.setValueAtTime(1, start);
  }
  source.start(start);
  scheduleNarrationSegment(context, start);
  gateway?.notePlaybackScheduled();
  if (context.state === 'running') gateway?.notePlaybackRunning();
  voice.nextPlayTime = start + buffer.duration;
  voice.lastAudioAt = Date.now();
  if (first) {
    voice.playbackStartedAt = Date.now();
    voice.playbackChunks = 0;
    voice.playbackCancelled = false;
    liveDiagnostic('playback_started', {
      mimeType: String(mimeType || '').slice(0, 60),
      chunkBytes: pcm.length * 2,
      scheduledInMs: Math.max(0, Math.round((start - now) * 1000)),
      voiceState: state.voice
    });
  }
  voice.playbackChunks += 1;
  const entry = { source, gain };
  voice.sources.push(entry);
  source.onended = () => {
    try { gain.disconnect(); } catch {}
    if (generation !== voice.generation || responseEpoch !== voice.responseFence?.epoch) return;
    voice.sources = voice.sources.filter((item) => item !== entry);
    if (!voice.sources.length && !voice.playbackCancelled) {
      liveDiagnostic('playback_completed', {
        durationMs: voice.playbackStartedAt ? Date.now() - voice.playbackStartedAt : null,
        chunks: voice.playbackChunks,
        voiceState: state.voice
      });
      voice.playbackStartedAt = 0;
    }
    updatePill();
  };
}

function cancelPresentationContinuation() {
  if (voice.continuationTimer) clearTimeout(voice.continuationTimer);
  voice.continuationTimer = null;
  clearTimeout(voice.presentationResume?.timer);
  clearTimeout(voice.presentationResume?.deadline);
  voice.presentationResume = null;
}

function looksLikeCheckpoint(text = '') {
  const value = String(text).trim();
  if (!value) return false;
  if (/[?？]\s*$/.test(value)) return true;
  return /(would you like|shall i|do you want|want me to|should i|souhaitez-vous|voulez-vous|puis-je|dois-je|aimeriez-vous)/i.test(value);
}

function waitForPlaybackIdle(maxMs = 120000) {
  const started = Date.now();
  return new Promise((resolve) => {
    const check = () => {
      if (!voiceIsActive() || Date.now() - started >= maxMs) { setTimeout(resolve, 100); return; }
      if (!voice.sources.length && Date.now() - voice.lastAudioAt > 350) { setTimeout(resolve, 100); return; }
      setTimeout(check, 120);
    };
    check();
  });
}

function clearVisualTimers() {
  for (const timer of voice.visualTimers) clearTimeout(timer);
  voice.visualTimers = [];
  voice.narrationSegment = null;
}

function scheduleVisual(fn, delay, standalone = false) {
  const timer = setTimeout(() => {
    voice.visualTimers = voice.visualTimers.filter((item) => item !== timer);
    if (!voice.active || (!standalone && (!state.presentation.active || state.presentation.paused))) return;
    fn();
  }, delay);
  voice.visualTimers.push(timer);
}

function applyOpeningVisual(projectId) {
  beginNarrationCues(projectId, null, 0, 'problem');
}

function applyContributionVisual(projectId) {
  beginNarrationCues(projectId, null, 0, 'contribution');
}

function autoNode(projectId, stepIndex) {
  const project = projectId ? PROJECT_BY_ID[projectId] : null;
  const nodes = project?.flow?.nodes || [];
  if (!nodes.length || stepIndex < 1 || stepIndex > nodes.length) return null;
  return { nodes, node: nodes[stepIndex - 1], total: nodes.length };
}

function autoStepPrompt(projectId, stepIndex) {
  const data = autoNode(projectId, stepIndex);
  if (!data) return '';
  const final = stepIndex >= data.total;
  return `[Step ${stepIndex}/${data.total}: ${data.node.title}] ${data.node.explanation}
Narrate in 2-3 sentences, connect to the previous point, then stop. The visual is selected; no tools.${final ? ' This is the final step: end with one short concluding sentence. Do not call endPresentation.' : ''}`;
}

function autoOpeningPrompt() {
  return '[Presentation opening] In at most two sentences, explain only the business problem. No tools.';
}

function autoContributionPrompt(projectId) {
  const project = projectId ? PROJECT_BY_ID[projectId] : null;
  const contribution = String(project?.overview?.contribution?.lead || '').trim().slice(0, 420);
  return `[Nour’s contribution] Explain it in 2 sentences.${contribution ? `\n${contribution}` : ''} Do not repeat the problem or solution; no tools.`;
}

function beginNarrationCues(projectId, nodeId = null, _stepIndex = 0, phase = '') {
  const project = PROJECT_BY_ID[projectId];
  const actions = narrationSegment(project, nodeId, phase);
  const epoch = aiActionEpoch;
  voice.narrationSegment = actions.length ? { actions, epoch } : null;
}

async function startPortfolioPresentation(scope = 'all', { toolInitiated = false } = {}) {
  const epoch = aiActionEpoch;
  const locale = resolveConversationLocale({ message: voice.userText || '', previous: state.conversationLocale, server: state.locale });
  const steps = createPortfolioPresentation({ locale, scope });
  const status = window.NourOS;
  if (!steps.length || !status) return false;
  if (!voiceIsActive()) return false;
  clearVisualTimers();
  cancelPresentationContinuation();
  let resolveReady;
  const tour = { scope, locale, steps, index: 0, finishing: false, nudges: 0,
    needsOpeningPrompt: !toolInitiated, ready: new Promise((resolve) => { resolveReady = resolve; }), readyState: false };
  voice.portfolioTour = tour;
  voice.autoPresentation = true;
  voice.autoFinalPending = false;
  voice.autoStartedAt = Date.now();
  voice.continuationCount = 0;
  state.presentation = { active: true, projectId: null, nodeId: null, paused: false,
    stepIndex: 1, totalSteps: steps.length, label: locale === 'fr' ? 'Visite du portfolio' : 'Portfolio tour', kind: 'portfolio' };
  try {
    await status.applyPresentationAction?.({ type: 'presentationStart', totalSteps: steps.length, label: state.presentation.label });
    if (epoch !== aiActionEpoch || voice.responseFence?.blocked || !voiceIsActive() || voice.portfolioTour !== tour) return false;
    const first = steps[0];
    const navigated = first.navigation ? await runActions([first.navigation]) : { ok: true };
    if (!navigated.ok || epoch !== aiActionEpoch || voice.responseFence?.blocked || voice.portfolioTour !== tour || !voiceIsActive()) return false;
    await status.applyPresentationAction?.({ type: 'presentationStep', stepIndex: 1, totalSteps: steps.length, label: first.subject });
    if (toolInitiated) voice.narrationSegment = { actions: [{ type: 'pointToElement', targetId: first.targetId }], standalone: true,
      epoch: aiActionEpoch, revision: interfaceNavigationRevision };
    tour.readyState = true;
    updatePill();
    return true;
  } finally {
    resolveReady(tour.readyState);
  }
}

async function advancePortfolioPresentation() {
  const tour = voice.portfolioTour;
  if (!tour || !voiceIsActive() || !state.presentation.active || state.presentation.paused || !voice.autoPresentation) return false;
  if (tour.finishing) {
    clearVisualTimers();
    voice.portfolioTour = null;
    voice.autoPresentation = false;
    voice.autoStartedAt = 0;
    state.presentation = { active: false, projectId: null, nodeId: null, paused: false, stepIndex: 0, totalSteps: 0, label: '' };
    await window.NourOS?.applyPresentationAction?.({ type: 'presentationEnd' });
    window.NourOS?.cancelPresentationActions?.();
    sendLiveContextUpdate(true, { kind: 'presentation' });
    updatePill();
    return true;
  }
  const nextIndex = tour.index + 1;
  if (nextIndex >= tour.steps.length) {
    tour.finishing = true;
    voice.narrationSegment = null;
    const conclusion = state.locale === 'fr'
      ? '[Conclusion de la visite] En une phrase naturelle, résumez le fil qui relie le parcours, la méthode et les projets. N’inventez rien; aucun outil ni déplacement.'
      : '[Tour conclusion] In one natural sentence, connect the thread linking the career, approach and projects. Add no new claims; no tools or navigation.';
    voice.autonomousTurn = true;
    return sendLive('sendClientContent', { turns: conclusion, turnComplete: true });
  }
  const step = tour.steps[nextIndex];
  const epoch = aiActionEpoch;
  if (step.navigation) {
    const result = await runActions([step.navigation]);
    if (!result.ok || epoch !== aiActionEpoch || voice.portfolioTour !== tour) return false;
  }
  if (epoch !== aiActionEpoch || voice.portfolioTour !== tour || !voiceIsActive()) return false;
  tour.index = nextIndex;
  state.presentation = { ...state.presentation, stepIndex: nextIndex + 1, label: step.subject };
  await window.NourOS?.applyPresentationAction?.({ type: 'presentationStep', stepIndex: nextIndex + 1,
    totalSteps: tour.steps.length, label: step.subject });
  if (epoch !== aiActionEpoch || voice.portfolioTour !== tour) return false;
  voice.narrationSegment = { actions: [{ type: 'pointToElement', targetId: step.targetId }], standalone: true,
    epoch, revision: interfaceNavigationRevision };
  voice.autonomousTurn = true;
  touchVoiceActivity();
  if (!sendLive('sendClientContent', { turns: portfolioStepPrompt(step, {
    locale: tour.locale, progress: nextIndex + 1,
    total: tour.steps.length
  }), turnComplete: true })) return false;
  updatePill();
  return true;
}

function scheduleNarrationSegment(context, scheduledAt) {
  const segment = voice.narrationSegment;
  if (!segment || (!segment.standalone && (!voice.autoPresentation || !state.presentation.active || state.presentation.paused))) return;
  voice.narrationSegment = null;
  const deadline = performance.now() + 4000;
  const tick = () => {
    if (segment.epoch !== aiActionEpoch || (segment.revision !== undefined && segment.revision !== interfaceNavigationRevision) ||
        voice.outputContext !== context || performance.now() > deadline) return;
    if (scheduledAt > context.currentTime) {
      scheduleVisual(tick, Math.max(8, (scheduledAt - context.currentTime) * 1000), segment.standalone);
      return;
    }
    void runActions(segment.actions);
  };
  scheduleVisual(tick, Math.max(0, (scheduledAt - context.currentTime) * 1000), segment.standalone);
}

function prepareVoiceEvidence() {
  if (voice.evidenceHandled) return;
  voice.evidenceHandled = true;
  if (voice.autoPresentation || voice.narrationSegment || voice.modelVisual || !voice.userText ||
      voice.evidenceRevision !== interfaceNavigationRevision) return;
  const context = { ...(portfolioContext() || {}), live: true };
  const visible = (id) => context.targets?.some((target) => target.id === id && target.visible);
  const guidance = planPortfolioEvidence(voice.userText, context, (name, args) => {
    const { targetId, targetIds, projectId, chapterId, section } = args;
    let action;
    if (['pointToElement', 'highlightElement'].includes(name) && visible(targetId)) action = { type: name, targetId };
    if (name === 'compareElements' && targetIds.every(visible)) action = { type: name, targetIds };
    if (['openProject', 'presentProject'].includes(name) && Object.hasOwn(PROJECT_BY_ID, projectId)) action = { type: 'openProject', projectId, route: `/projects/${projectId}` };
    if (name === 'openJourneyChapter' && Object.hasOwn(CHAPTER_BY_ID, chapterId)) action = { type: name, chapterId, route: `/journey/${chapterId}` };
    if (name === 'openSection' && section === 'me') action = { type: 'navigate', section, route: '/me' };
    if (name === 'presentPortfolio') action = { type: 'presentationTourStart', scope: args.scope || 'all' };
    return { ok: Boolean(action), action };
  });
  if (guidance.actions?.length) voice.narrationSegment = { actions: guidance.actions, standalone: true,
    epoch: aiActionEpoch, revision: interfaceNavigationRevision };
}

async function advanceAutoPresentation() {
  if (voice.portfolioTour) return advancePortfolioPresentation();
  if (!voiceIsActive() || !voice.autoPresentation || !state.presentation.active || state.presentation.paused) return false;
  const projectId = state.presentation.projectId;
  const current = Number(state.presentation.stepIndex) || 0;
  const data = autoNode(projectId, current + 1);
  if (!data) {
    if (!voice.autoFinalPending) {
      voice.autoFinalPending = true;
      try {
        sendLive('sendClientContent', { turns: '[Presentation conclusion — not a visitor message] Conclude the presentation naturally in one short sentence. Do not call presentation tools; the interface will end it.', turnComplete: true });
      } catch {}
    }
    return true;
  }
  const next = current + 1;
  const epoch = aiActionEpoch;
  const project = PROJECT_BY_ID[projectId];
  if (!project) return false;
  await runActions(stepSelection(project, data.node, next, data.total));
  if (epoch !== aiActionEpoch || !voiceIsActive() || !voice.autoPresentation || !state.presentation.active || state.presentation.paused) return false;
  if (next >= data.total) voice.autoFinalPending = true;
  beginNarrationCues(projectId, data.node.id, next);
  try {
    sendLive('sendClientContent', { turns: autoStepPrompt(projectId, next), turnComplete: true });
  } catch {}
  return true;
}

function scheduleAutoPresentation(finalText = '') {
  if (!voiceIsActive() || !voice.autoPresentation || !state.presentation.active || state.presentation.paused) return;
  const epoch = aiActionEpoch;
  cancelPresentationContinuation();
  voice.continuationTimer = setTimeout(async () => {
    voice.continuationTimer = null;
    if (!voiceIsActive() || !voice.autoPresentation || !state.presentation.active || state.presentation.paused || epoch !== aiActionEpoch) return;
    await waitForPlaybackIdle();
    if (!voiceIsActive() || !voice.autoPresentation || !state.presentation.active || state.presentation.paused || epoch !== aiActionEpoch) return;
    if (voice.portfolioTour) {
      const tour = voice.portfolioTour;
      if (tour.needsOpeningPrompt) {
        if (!await tour.ready || voice.portfolioTour !== tour || !voiceIsActive()) return;
        tour.needsOpeningPrompt = false;
        const step = tour.steps[tour.index];
        voice.narrationSegment = { actions: [{ type: 'pointToElement', targetId: step.targetId }], standalone: true,
          epoch: aiActionEpoch, revision: interfaceNavigationRevision };
        voice.autonomousTurn = true;
        sendLive('sendClientContent', { turns: portfolioStepPrompt(step, {
          locale: tour.locale, progress: tour.index + 1, total: tour.steps.length, opening: true
        }), turnComplete: true });
        return;
      }
      if (String(finalText || '').trim().length <= 20 && tour.nudges < 1 && !tour.finishing) {
        tour.nudges++;
        const step = tour.steps[tour.index];
        voice.autonomousTurn = true;
        sendLive('sendClientContent', { turns: portfolioStepPrompt(step, {
          locale: tour.locale, progress: tour.index + 1,
          total: tour.steps.length
        }), turnComplete: true });
        return;
      }
      tour.nudges = 0;
      await advancePortfolioPresentation();
      return;
    }
    const spoken = String(finalText || '').trim().length > 20;
    if (!spoken && voice.narrationNudges < 2) {
      voice.narrationNudges += 1;
      const nudge = state.presentation.stepIndex > 0
        ? `[Step ${state.presentation.stepIndex}/${state.presentation.totalSteps}] Continue narrating this step now. No tools.`
        : autoOpeningPrompt();
      sendLive('sendClientContent', { turns: nudge, turnComplete: true });
      return;
    }
    if (state.presentation.stepIndex === 0 && voice.openingPhase === 0) {
      voice.openingPhase = 1;
      beginNarrationCues(state.presentation.projectId, null, 0, 'solution');
      sendLive('sendClientContent', { turns: '[Presentation solution] Explain how the system addresses the problem and its business value in two sentences. No tools.', turnComplete: true });
      return;
    }
    if (state.presentation.stepIndex === 0 && voice.openingPhase === 1) {
      voice.openingPhase = 2;
      await applyContributionVisual(state.presentation.projectId);
      if (epoch !== aiActionEpoch) return;
      try {
        sendLive('sendClientContent', { turns: autoContributionPrompt(state.presentation.projectId), turnComplete: true });
      } catch {}
      return;
    }
    if (epoch !== aiActionEpoch) return;
    if (voice.autoFinalPending) {
      const projectId = state.presentation.projectId;
      const finalEpoch = aiActionEpoch;
      voice.autoPresentation = false;
      voice.autoFinalPending = false;
      voice.autoStartedAt = 0;
      clearVisualTimers();
      await runActions([
        { type: 'resetZoom' },
        { type: 'zoomToElement', targetId: `flow:${projectId}`, scale: 0.6 },
        { type: 'traceWorkflow', projectId, mode: 'all', preserveViewport: true }
      ]);
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (finalEpoch === aiActionEpoch && !state.presentation.paused) {
        await runActions([{ type: 'traceWorkflow', projectId, mode: 'all', preserveViewport: true }]);
      }
      await new Promise((resolve) => setTimeout(resolve, 1200));
      if (finalEpoch !== aiActionEpoch || state.presentation.paused || !voice.active) return;
      state.presentation = { active: false, projectId: null, nodeId: null, paused: false, stepIndex: 0, totalSteps: 0, label: '' };
      await window.NourOS?.applyPresentationAction?.({ type: 'presentationEnd' });
      window.NourOS?.cancelPresentationActions?.();
      updatePill();
      return;
    }
    await advanceAutoPresentation();
  }, voice.tokenPressure === 'hard' ? 2200 : voice.tokenPressure === 'soft' ? 1500 : 900);
}

function schedulePresentationContinuation(finalText = '') {
  if (!voiceIsActive() || !state.presentation.active || state.presentation.paused || !voice.presentationActionPending) return;
  if (looksLikeCheckpoint(finalText)) {
    voice.presentationActionPending = false;
    return;
  }
  cancelPresentationContinuation();
  const epoch = aiActionEpoch;
  voice.continuationTimer = setTimeout(async () => {
    voice.continuationTimer = null;
    if (!voiceIsActive() || !state.presentation.active || state.presentation.paused || epoch !== aiActionEpoch) return;
    await waitForPlaybackIdle();
    if (!voiceIsActive() || !state.presentation.active || state.presentation.paused || epoch !== aiActionEpoch) return;
    voice.presentationActionPending = false;
    voice.continuationCount += 1;
    if (voice.continuationCount > 24) return;
    touchVoiceActivity();
    voice.autonomousTurn = true;
    try {
      const nudge = '[Presentation continuation] Continue the current step in 2-3 sentences, connect it to the previous point, then stop. Visuals are managed; no navigation tools. Conclude with endPresentation only if the subject is complete.';
      sendLive('sendClientContent', { turns: nudge, turnComplete: true });
    } catch {}
  }, voice.tokenPressure === 'hard' ? 2200 : voice.tokenPressure === 'soft' ? 1500 : 650);
}

function requestPresentationResume() {
  if (!voiceIsActive() || !state.presentation.active) return;
  cancelPresentationContinuation();
  const resume = { id: randomId(12), epoch: aiActionEpoch };
  voice.presentationResume = resume;
  updatePill();
  resume.deadline = setTimeout(() => {
    if (voice.presentationResume === resume) void failPresentationResume();
  }, 10_000);
  resume.timer = setTimeout(async () => {
    await waitForPlaybackIdle(8000);
    sendPresentationResume(resume);
  }, 350);
}

function sendPresentationResume(resume) {
  if (voice.presentationResume !== resume || resume.epoch !== aiActionEpoch ||
      !state.presentation.active || state.presentation.paused) return;
  const nudge = state.presentation.stepIndex > 0
    ? voice.portfolioTour
      ? portfolioStepPrompt(voice.portfolioTour.steps[voice.portfolioTour.index], {
          locale: voice.portfolioTour.locale,
          progress: voice.portfolioTour.index + 1, total: voice.portfolioTour.steps.length, resume: true
        })
      : autoStepPrompt(state.presentation.projectId, state.presentation.stepIndex).replace('Narrate in 2-3 sentences', 'Resume this step in 2-3 sentences')
    : '[Presentation resume] Continue from the current context in one segment. Do not ask permission or repeat covered material.';
  if (voice.portfolioTour) {
    const step = voice.portfolioTour.steps[voice.portfolioTour.index];
    voice.narrationSegment = { actions: [{ type: 'pointToElement', targetId: step.targetId }], standalone: true,
      epoch: aiActionEpoch, revision: interfaceNavigationRevision };
  }
  touchVoiceActivity();
  if (!sendLive('sendClientContent', {
    turns: nudge, turnComplete: true, ...(voice.gateway ? { resumeId: resume.id } : {})
  })) {
    void failPresentationResume();
  } else if (!voice.gateway) {
    onPresentationResumeStatus({ resumeId: resume.id, resumeStatus: 'accepted' });
  }
}

function onPresentationResumeStatus({ resumeId, resumeStatus }) {
  const resume = voice.presentationResume;
  if (!resume || resume.id !== resumeId || resume.epoch !== aiActionEpoch) return;
  if (resumeStatus === 'busy') {
    clearTimeout(resume.timer);
    resume.timer = setTimeout(() => sendPresentationResume(resume), 500);
  } else if (resumeStatus === 'accepted') {
    cancelPresentationContinuation();
    voice.autonomousTurn = true;
    voice.awaitingReply = true;
    updatePill();
  }
}

async function failPresentationResume() {
  cancelPresentationContinuation();
  await handlePresentationControl('pause');
  showChatNotice(state.locale === 'fr'
    ? 'La présentation n’a pas pu reprendre. Réessayez.'
    : 'The presentation could not resume. Try Resume again.');
}

function touchVoiceActivity() {
  voice.lastActivityAt = Date.now();
}

function toggleMicMute() {
  if (!voiceIsActive()) return;
  voice.muted = !voice.muted;
  for (const track of voice.mic?.getAudioTracks?.() || []) track.enabled = !voice.muted;
  touchVoiceActivity();
  updatePill();
}

async function endLiveSession() {
  if (!voiceIsActive() && !voice.recoveryTimer) return;
  voice.endReason = 'user_end';
  liveDiagnostic('explicit_end');
  aiActionEpoch += 1;
  clearVisualTimers();
  voice.resumeGraceUntil = 0;
  voice.visitorActivityAt = 0;
  voice.autoPresentation = false;
  voice.autoFinalPending = false;
  voice.autoStartedAt = 0;
  voice.openingPhase = 0;
  voice.userSpeaking = false;
  voice.narrationNudges = 0;
  clearVisualTimers();
  cancelPresentationContinuation();
  window.NourOS?.cancelPresentationActions?.();
  state.presentation = { active: false, projectId: null, nodeId: null, paused: false, stepIndex: 0, totalSteps: 0, label: '' };
  await Promise.all([stopVoice(), window.NourOS?.applyPresentationAction?.({ type: 'presentationEnd' })]);
}

function startInactivityWatch() {
  stopInactivityWatch();
  voice.lastActivityAt = Date.now();
  voice.inactivityTimer = setInterval(() => {
    if (!voiceIsActive()) return;
    if (Date.now() - voice.lastActivityAt < 5 * 60_000) return;
    void endForInactivity();
  }, 30_000);
}

function stopInactivityWatch() {
  if (voice.inactivityTimer) clearInterval(voice.inactivityTimer);
  voice.inactivityTimer = null;
}

async function endForInactivity() {
  if (!voiceIsActive()) return;
  voice.endReason = 'inactivity';
  liveDiagnostic('session_end_requested', { reason: 'inactivity' });
  await stopVoice();
  setState('error');
  showVoiceError(state.locale === 'fr'
    ? 'La session vocale a pris fin après une longue période d’inactivité. Relancez la voix pour continuer.'
    : 'The voice session ended after a period of inactivity. Start voice again to continue.');
}

function readMicSettings(stream) {
  const track = stream?.getAudioTracks?.()[0];
  const settings = track?.getSettings?.() || {};
  return {
    echoCancellation: typeof settings.echoCancellation === 'boolean' ? settings.echoCancellation : null,
    noiseSuppression: typeof settings.noiseSuppression === 'boolean' ? settings.noiseSuppression : null,
    autoGainControl: typeof settings.autoGainControl === 'boolean' ? settings.autoGainControl : null,
    sampleRate: Number(settings.sampleRate) || null,
    channelCount: Number(settings.channelCount) || null
  };
}

function normalizeVoiceActivity(message) {
  const raw = message.voiceActivity?.voiceActivityType
    || message.voiceActivity?.type
    || message.voiceActivityDetectionSignal?.vadSignalType;
  if (raw === 'ACTIVITY_START' || raw === 'START_OF_SPEECH' || raw === 'VAD_SIGNAL_TYPE_SOS') return 'start';
  if (raw === 'ACTIVITY_END' || raw === 'END_OF_SPEECH' || raw === 'VAD_SIGNAL_TYPE_EOS') return 'end';
  return null;
}

function confirmInterruption(source, decision = {}) {
  const now = Date.now();
  if (voice.responseFence?.blocked && voice.lastInterruptionAt && now - voice.lastInterruptionAt < 900) {
    liveDiagnostic('interruption_duplicate', {
      source,
      lastSource: voice.interruptionSource || '',
      duplicateAfterMs: now - voice.lastInterruptionAt,
      voiceState: state.voice
    });
    return false;
  }
  const duringPlayback = state.voice === 'speaking' || voice.sources.length > 0;
  const presentationActive = state.presentation.active;
  const presentationPaused = state.presentation.paused;
  voice.lastInterruptionAt = now;
  voice.interruptionSource = source;
  cancelVoiceOutput(source);
  voice.autonomousTurn = false;
  voice.tourVisitorSpoke = true;
  voice.autoPresentation = false;
  voice.autoStartedAt = 0;
  aiActionEpoch += 1;
  clearVisualTimers();
  cancelPresentationContinuation();
  voice.presentationActionPending = false;
  window.NourOS?.cancelPresentationActions?.();
  if (presentationActive && !presentationPaused) {
    state.presentation = { ...state.presentation, paused: true };
    liveDiagnostic('presentation_pause', { reason: source, voiceState: state.voice });
    window.NourOS?.applyPresentationAction?.({ type: 'presentationPause' });
  }
  setState('listening');
  flushLiveContextIfDirty();
  liveDiagnostic('interruption_confirmed', {
    source,
    duringPlayback,
    presentationActive,
    presentationPaused,
    latencyMs: decision.latencyMs ?? null,
    level: Math.round(voice.lastLevel || 0),
    threshold: decision.threshold ?? null,
    noiseFloor: decision.noiseFloor ?? null,
    blocks: decision.blocks ?? null,
    cv: decision.cv ?? null,
    providerSeeded: decision.providerSeeded ?? false,
    voiceState: state.voice
  });
  return true;
}

function finishConfirmedSpeech(source, decision = {}) {
  voice.userSpeaking = false;
  const shouldSendEnd = source === 'local' && !voice.audioStreamEndSent;
  if (shouldSendEnd && sendLive('sendRealtimeInput', { audioStreamEnd: true })) {
    voice.audioStreamEndSent = true;
  }
  if (voice.active && !voice.sources.length) {
    voice.awaitingReply = true;
    updatePill();
  }
  liveDiagnostic('local_speech_end', {
    source,
    durationMs: decision.durationMs ?? null,
    peakLevel: decision.peakLevel ?? decision.peak ?? Math.round(voice.lastLevel || 0),
    threshold: decision.threshold ?? null,
    noiseFloor: decision.noiseFloor ?? null,
    latencyMs: decision.latencyMs ?? null,
    presentationActive: state.presentation.active,
    presentationPaused: state.presentation.paused,
    audioStreamEndSent: voice.audioStreamEndSent,
    voiceState: state.voice
  });
}

function handleProviderVoiceActivity(activity) {
  const now = Date.now();
  if (activity === 'start') {
    const decision = voice.speechGate?.providerStart(now);
    liveDiagnostic('provider_voice_activity', {
      activity: 'start',
      confirmed: decision?.event === 'confirmed',
      pending: Boolean(decision?.pending),
      duplicate: Boolean(decision?.duplicate),
      sourceCount: voice.sources.length,
      presentationActive: state.presentation.active,
      localSpeechActive: voice.userSpeaking,
      level: Math.round(voice.lastLevel || 0)
    });
    if (decision?.event === 'confirmed') {
      voice.userSpeaking = true;
      voice.audioStreamEndSent = false;
      voice.visitorActivityAt = now;
      voice.userSpeechStartedAt = decision.startedAt || now;
      confirmInterruption(decision.source, decision);
    }
    return;
  }
  if (activity === 'end') {
    const decision = voice.speechGate?.providerEnd(now);
    liveDiagnostic('provider_voice_activity', {
      activity: 'end',
      ended: decision?.event === 'end',
      reason: decision?.reason || '',
      sourceCount: voice.sources.length,
      presentationActive: state.presentation.active,
      localSpeechActive: voice.userSpeaking,
      level: Math.round(voice.lastLevel || 0)
    });
    if (decision?.event === 'end') finishConfirmedSpeech('provider', decision);
  }
}

function handleProviderInterrupted() {
  const now = Date.now();
  const decision = voice.speechGate?.providerInterrupted(now);
  const duringPlayback = state.voice === 'speaking' || voice.sources.length > 0;
  liveDiagnostic('provider_interrupted', {
    confirmed: decision?.event === 'confirmed',
    duplicate: Boolean(decision?.duplicate),
    source: decision?.source || '',
    latencyMs: decision?.latencyMs ?? null,
    duringPlayback,
    sourceCount: voice.sources.length,
    voiceState: state.voice,
    presentationActive: state.presentation.active,
    presentationPaused: state.presentation.paused,
    autoPresentation: voice.autoPresentation,
    localSpeechActive: voice.userSpeaking,
    level: Math.round(voice.lastLevel || 0)
  });
  if (decision?.event === 'confirmed') {
    voice.userSpeaking = true;
    voice.audioStreamEndSent = false;
    voice.visitorActivityAt = now;
    voice.userSpeechStartedAt = decision.startedAt || now;
    confirmInterruption(decision.source, decision);
  }
  // Even an apparent false-positive VAD can end the model's generation. Stop
  // rendering that generation without declaring the visitor to be speaking.
  if (!voice.responseFence?.blocked) cancelVoiceOutput('provider_interrupted', true);
}

function handleVisitorAudioLevel(level, blockMs = 20) {
  const now = Date.now();
  voice.lastLevel = level;
  const gate = voice.speechGate;
  if (!gate) return;
  const decision = gate.observe({
    level,
    at: now,
    playbackActive: state.voice === 'speaking' || voice.sources.length > 0,
    echoCancellation: voice.micSettings?.echoCancellation ?? null,
    blockMs
  });
  if (decision.event === 'candidate') {
    liveDiagnostic('local_speech_candidate', {
      level: Math.round(level),
      threshold: decision.threshold,
      noiseFloor: decision.noiseFloor,
      duringPlayback: decision.duringPlayback,
      providerSeeded: decision.providerSeeded,
      voiceState: state.voice
    });
  } else if (decision.event === 'confirmed') {
    voice.userSpeaking = true;
    voice.audioStreamEndSent = false;
    voice.visitorActivityAt = now;
    voice.userSpeechStartedAt = decision.startedAt || now;
    liveDiagnostic('local_barge_in', {
      source: decision.source,
      level: Math.round(level),
      threshold: decision.threshold,
      noiseFloor: decision.noiseFloor,
      duringPlayback: decision.duringPlayback,
      sourceCount: voice.sources.length,
      presentationActive: state.presentation.active,
      presentationPaused: state.presentation.paused,
      voiceState: state.voice,
      msSincePlaybackStart: voice.playbackStartedAt ? now - voice.playbackStartedAt : null,
      latencyMs: decision.latencyMs,
      blocks: decision.blocks,
      cv: decision.cv,
      providerSeeded: decision.providerSeeded ?? false,
      worklet: Boolean(voice.micNode)
    });
    confirmInterruption(decision.source, decision);
  } else if (decision.event === 'end') {
    finishConfirmedSpeech('local', decision);
  } else if (decision.event === 'rejected') {
    liveDiagnostic('local_speech_rejected', {
      reason: decision.reason,
      level: Math.round(level),
      threshold: decision.threshold,
      noiseFloor: decision.noiseFloor,
      cv: decision.cv,
      voiceState: state.voice
    });
  }
}

function micConstraints() {
  return { audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
}

async function createMicWorklet(context) {
  if (!context.audioWorklet?.addModule || typeof AudioWorkletNode === 'undefined') return null;
  try {
    await context.audioWorklet.addModule(new URL(`./audio-worklet.js?v=${AUDIO_WORKLET_VERSION}`, import.meta.url));
    return new AudioWorkletNode(context, 'nupa-mic-resampler', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit',
      processorOptions: { targetRate: MIC_TARGET_RATE }
    });
  } catch (error) {
    console.warn('Nupa microphone worklet unavailable; using filtered fallback', error);
    return null;
  }
}

function connectMicSource(source) {
  if (!source) return;
  source.connect(voice.analyser);
  if (voice.micNode) source.connect(voice.micNode);
  else if (voice.micFilters[0]) source.connect(voice.micFilters[0]);
}

async function setupInputGraph(generation) {
  const context = voice.inputContext;
  if (!context) return;
  voice.analyser = context.createAnalyser();
  voice.analyser.fftSize = 256;
  voice.analyser.smoothingTimeConstant = 0.72;
  voice.silentGain = context.createGain();
  voice.silentGain.gain.value = 0;
  voice.analyser.connect(voice.silentGain);
  voice.silentGain.connect(context.destination);

  const worklet = await createMicWorklet(context);
  if (generation !== voice.generation || context !== voice.inputContext) {
    try { worklet?.port.close(); worklet?.disconnect(); } catch {}
    return;
  }
  if (worklet) {
    voice.micNode = worklet;
    worklet.port.onmessage = (event) => {
      const data = event.data;
      if (data?.type !== 'samples' || !canSendLive() || voice.muted) return;
      const pcm = new Int16Array(data.buffer);
      if (!pcm.length) return;
      let energy = 0;
      for (let index = 0; index < pcm.length; index += 1) energy += pcm[index] * pcm[index];
      forwardMicBlock(pcm, Math.sqrt(energy / pcm.length), 20);
    };
    worklet.connect(voice.silentGain);
    return;
  }

  const first = context.createBiquadFilter();
  first.type = 'lowpass';
  first.frequency.value = 7200;
  first.Q.value = 0.707;
  const second = context.createBiquadFilter();
  second.type = 'lowpass';
  second.frequency.value = 7200;
  second.Q.value = 0.707;
  first.connect(second);
  voice.micFilters = [first, second];
  voice.processor = context.createScriptProcessor(4096, 1, 1);
  voice.processor.onaudioprocess = (event) => {
    if (!canSendLive() || voice.muted) return;
    const samples = event.inputBuffer.getChannelData(0);
    let energy = 0;
    for (let index = 0; index < samples.length; index += 1) energy += samples[index] * samples[index];
    forwardMicBlock(
      resampleTo16k(samples, context.sampleRate),
      Math.sqrt(energy / samples.length) * 32768,
      (samples.length / context.sampleRate) * 1000
    );
  };
  second.connect(voice.processor);
  voice.processor.connect(voice.silentGain);
}

function forwardMicBlock(pcm, level, durationMs) {
  const send = () => {
    try {
      sendLive('sendRealtimeInput', { audio: { data: base64FromInt16(pcm), mimeType: 'audio/pcm;rate=16000' } });
    } catch {}
  };
  if (voice.gateway) {
    // A local speech-end decision can send audioStreamEnd synchronously.
    // Put the block that triggered it on the wire first.
    voice.session?.noteMicFrame();
    send();
    handleVisitorAudioLevel(level, durationMs);
  } else {
    handleVisitorAudioLevel(level, durationMs);
    send();
  }
}

function attachMicTrackEnd(stream) {
  for (const track of stream?.getAudioTracks?.() || []) {
    track.onended = () => { if (voice.active && voice.mic === stream) void refreshMicrophone(); };
  }
}

async function refreshMicrophone() {
  if (!voice.active || !voice.inputContext || !voice.lifecycle) return;
  const lifecycle = voice.lifecycle;
  if (voice.refreshOwner === lifecycle) return;
  voice.refreshOwner = lifecycle;
  const context = voice.inputContext;
  const current = () => voice.active && voice.lifecycle === lifecycle && voice.inputContext === context;
  const dispose = (stream) => stream?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
  let stream;
  let source;
  try {
    stream = await boundedVoiceOperation(lifecycle.signal, VOICE_TIMEOUTS.microphone, 'MICROPHONE_TIMEOUT',
      () => navigator.mediaDevices.getUserMedia(micConstraints()), dispose);
    if (!current()) return;
    const previous = voice.mic;
    for (const track of stream.getAudioTracks()) track.enabled = !voice.muted;
    source = context.createMediaStreamSource(stream);
    connectMicSource(source);
    attachMicTrackEnd(stream);
    if (voice.micSource) {
      try { voice.micSource.disconnect(); } catch {}
    }
    voice.mic = stream;
    voice.micSource = source;
    voice.micSettings = readMicSettings(stream);
    voice.micNode?.port.postMessage({ type: 'reset' });
    dispose(previous);
  } catch (error) {
    if (!current()) return;
    voice.endReason = 'microphone_error';
    liveDiagnostic('microphone_error', {
      errorName: String(error?.name || '').slice(0, 64),
      errorCode: String(error?.code || '').slice(0, 64)
    });
    showVoiceError(state.locale === 'fr'
      ? 'Le microphone a changé ou n’est plus disponible. Relancez la voix.'
      : 'The microphone changed or is no longer available. Restart voice.');
    await stopVoice();
    setState('error');
  } finally {
    if (voice.mic !== stream) { try { source?.disconnect(); } catch {} dispose(stream); }
    if (voice.refreshOwner === lifecycle) voice.refreshOwner = null;
  }
}

function resumeAudioContexts() {
  for (const context of [voice.inputContext, voice.outputContext]) {
    if (context?.state === 'suspended') context.resume().catch(() => {});
  }
}

function handleAudioVisibility() {
  if (document.hidden) {
    voice.wasHidden = true;
    return;
  }
  if (!voice.wasHidden) return;
  voice.wasHidden = false;
  const wasSuspended = voice.outputContext?.state === 'suspended' || voice.inputContext?.state === 'suspended';
  resumeAudioContexts();
  if (wasSuspended) {
    stopPlayback(10, 'audio_visibility');
    voice.nextPlayTime = 0;
  }
}

async function handleDeviceChange() {
  if (!voice.active) return;
  const track = voice.mic?.getAudioTracks?.()[0];
  if (!track || track.readyState === 'ended') await refreshMicrophone();
  else resumeAudioContexts();
}

document.addEventListener('visibilitychange', handleAudioVisibility);
window.addEventListener('focus', resumeAudioContexts);
window.addEventListener('pageshow', resumeAudioContexts);
navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

function usageTotals(metadata) {
  const details = (items) => Object.fromEntries((items || []).map((item) => [String(item.modality || '').toLowerCase(), Number(item.tokenCount || 0)]));
  const prompt = details(metadata?.promptTokensDetails);
  const response = details(metadata?.responseTokensDetails);
  return { text: prompt.text || 0, audioIn: prompt.audio || 0, audioOut: response.audio || 0, thoughts: Number(metadata?.thoughtsTokenCount || 0) };
}

function noteLiveUsage(metadata) {
  if (!metadata) return;
  const details = usageTotals(metadata);
  const prompt = Number(metadata.promptTokenCount || 0) || details.text + details.audioIn;
  if (!prompt) return;
  const now = Date.now();
  voice.lastPromptTotal = prompt;
  voice.contextTokens = prompt;
  // Live usage metadata reports the prompt tokens processed for this turn.
  // Summing those reports over 60 seconds is a conservative input-TPM proxy.
  voice.usageSamples.push({ at: now, input: prompt });
  voice.usageSamples = pruneUsageSamples(voice.usageSamples, now);
  voice.inputTpm = rollingInputTokens(voice.usageSamples, now);
  voice.peakInputTpm = Math.max(voice.peakInputTpm, voice.inputTpm);
  const pressure = classifyTokenPressure(voice.inputTpm, voice.tokenLimits);
  const changed = pressure !== voice.tokenPressure;
  voice.tokenPressure = pressure;
  if (changed && pressure !== 'normal') {
    liveDiagnostic('token_pressure', {
      inputTpm: Math.round(voice.inputTpm),
      contextTokens: voice.contextTokens,
      pressure
    });
  }
  if (now - voice.lastTokenDiagnosticAt >= 10_000) {
    voice.lastTokenDiagnosticAt = now;
    liveDiagnostic('token_window', {
      inputTpm: Math.round(voice.inputTpm),
      contextTokens: voice.contextTokens,
      peakInputTpm: Math.round(voice.peakInputTpm),
      pressure,
      samples: voice.usageSamples.length,
      promptReport: prompt,
      responseReport: Number(metadata.responseTokenCount || 0),
      totalReport: Number(metadata.totalTokenCount || 0),
      promptText: details.text,
      promptAudio: details.audioIn,
      responseAudio: details.audioOut
    });
  }
}

function usageDelta() {
  if (!voice.usage) return null;
  const current = usageTotals(voice.usage);
  const previous = voice.lastTotals;
  return {
    textInput: Math.max(0, current.text - previous.text),
    audioInput: Math.max(0, current.audioIn - previous.audioIn),
    audioOutput: Math.max(0, current.audioOut - previous.audioOut),
    thoughtsTokenCount: Math.max(0, current.thoughts - (previous.thoughts || 0))
  };
}

function appendVoiceTranscript(role, text) {
  if (!text) return;
  const key = role === 'user' ? 'userDraftId' : 'assistantDraftId';
  if (!voice[key]) {
    voice[key] = randomId(8);
    state.messages.push({ id: voice[key], role, content: '', actions: [], streaming: true });
  }
  const message = state.messages.find((item) => item.id === voice[key]);
  if (message) message.content += text;
  renderThread();
}

function finalizeVoiceDrafts() {
  for (const id of [voice.userDraftId, voice.assistantDraftId]) {
    if (!id) continue;
    const message = state.messages.find((item) => item.id === id);
    if (message) message.streaming = false;
  }
  voice.userDraftId = null;
  voice.assistantDraftId = null;
  renderThread();
}

async function persistVoiceTurn() {
  const userText = voice.userText.trim();
  const assistantText = voice.assistantText.trim();
  const usage = usageDelta();
  const observedOutput = Boolean(voice.outputObserved);
  const turnId = voice.turnId || randomId(12);
  voice.turnId = turnId;
  if (!userText && !assistantText && !usage && !observedOutput) return true;
  try {
    if (!voice.gateway) await api('/api/live/turn', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: state.sessionId,
        turnId,
        reservationId: voice.reservationId,
        locale: state.locale,
        userText: userText || (usage || observedOutput ? '[voice turn]' : ''),
        assistantText: assistantText || (usage || observedOutput ? '[voice response]' : ''),
        usage: usage || undefined,
        observedOutput
      })
    });
    voice.lastTotals = usageTotals(voice.usage);
    voice.turnId = null;
    voice.outputObserved = false;
    finalizeVoiceDrafts();
    voice.userText = '';
    voice.assistantText = '';
    voice.tourPrompt = '';
    voice.tourPromptSent = false;
    voice.tourActive = false;
    voice.tourVisitorSpoke = false;
    return true;
  } catch (error) {
    liveDiagnostic('usage_report_failed', {
      errorName: String(error?.name || '').slice(0, 64),
      errorCode: String(error?.code || '').slice(0, 64)
    });
    console.warn('Nupa voice turn could not be saved');
    return false;
  }
}

function pausePresentationForVoiceEnd() {
  if (!state.presentation.active || state.presentation.paused) return;
  state.presentation = { ...state.presentation, paused: true };
  liveDiagnostic('presentation_pause', { reason: 'voice_end', voiceState: state.voice });
  window.NourOS?.applyPresentationAction?.({ type: 'presentationPause' });
}

function handleLiveTool(toolCall) {
  const entries = (toolCall?.functionCalls || []).map((call) => {
    const entry = { call, epoch: voice.responseFence?.epoch, viewEpoch: aiActionEpoch,
      navigationRevision: voice.pendingTyped?.navigationRevision };
    voice.pendingTools.set(call.id, entry);
    return entry;
  });
  const run = () => handleLiveToolNow(entries);
  voice.toolQueue = voice.toolQueue.then(run, run);
  return voice.toolQueue;
}

async function handleLiveToolNow(entries) {
  const pending = (entry) => voice.pendingTools.get(entry.call.id) === entry && canSendLive();
  const responses = [];
  for (const entry of entries) {
    if (!pending(entry)) continue;
    const { call } = entry;
    const stale = () => entry.epoch !== voice.responseFence?.epoch || entry.viewEpoch !== aiActionEpoch || voice.responseFence?.blocked
      || (entry.navigationRevision !== undefined && entry.navigationRevision !== interfaceNavigationRevision);
    if (stale()) { responses.push({ id: call.id, name: call.name, response: { ok: false, error: 'TURN_CANCELLED' } }); continue; }
    try {
      const receptionistRequest = LIVE_RECEPTIONIST_TOOLS.has(call.name);
      if (voice.autoPresentation && receptionistRequest) {
        clearVisualTimers();
        voice.autoPresentation = false;
        voice.autoFinalPending = false;
        voice.autoStartedAt = 0;
        cancelPresentationContinuation();
        voice.presentationActionPending = false;
        if (state.presentation.active) {
          state.presentation = { ...state.presentation, paused: true };
          await window.NourOS?.applyPresentationAction?.({ type: 'presentationPause' });
        }
        updatePill();
      }
      const midSpeech = voice.autoPresentation && (state.voice === 'speaking' || state.voice === 'processing');
      const boundaryQuery = voice.autoPresentation && AUTO_QUERY_TOOLS.has(call.name);
      if (voice.autoPresentation && (midSpeech || call.name === 'endPresentation' || !boundaryQuery)) {
        responses.push({ id: call.id, name: call.name, response: {
          ok: true,
          managedByFrontend: true,
          step: state.presentation.stepIndex,
          totalSteps: state.presentation.totalSteps,
          message: midSpeech
            ? 'Wait for the current segment to end; the interface manages visuals.'
            : 'Visuals are managed by the interface. At a segment boundary you may retrieve facts, but do not navigate or call endPresentation.'
        } });
        continue;
      }
      const toolAbort = new AbortController();
      const result = await boundedVoiceOperation(voice.lifecycle?.signal, VOICE_TIMEOUTS.tool, 'VOICE_TOOL_TIMEOUT', () => api('/api/tools/execute', {
        method: 'POST',
        signal: toolAbort.signal,
        body: JSON.stringify({ sessionId: state.sessionId, name: call.name, args: call.args || {}, mode: 'live', locale: conversationLocale(), portfolioContext: portfolioContext() })
      })).finally(() => toolAbort.abort());
      if (!pending(entry)) continue;
      if (stale()) { responses.push({ id: call.id, name: call.name, response: { ok: false, error: 'TURN_CANCELLED' } }); continue; }
      let actions = result.ok ? result.actions || (result.action ? [result.action] : []) : [];
      if (call.name === 'presentPortfolio') actions = actions.map((action) => action?.type === 'presentationTourStart'
        ? { ...action, toolInitiated: true } : action);
      const portfolioActions = actions.filter((action) => !RECEPTIONIST_ACTION_TYPES.has(action.type));
      if (portfolioActions.length && voice.userText && (voice.evidenceRevision !== interfaceNavigationRevision ||
          planPortfolioEvidence(voice.userText, {}, () => ({ ok: false })).noEffects)) {
        responses.push({ id: call.id, name: call.name, response: { ok: false, error: 'VISUAL_CANCELLED' } });
        continue;
      }
      if (actions.length) voice.modelVisual = true;
      const prematureEnd = result.ok
        && call.name === 'endPresentation'
        && voice.autoPresentation
        && state.presentation.active
        && state.presentation.stepIndex < state.presentation.totalSteps;
      if (prematureEnd) actions = actions.filter((item) => item?.type !== 'presentationEnd');
      const gated = voice.tourActive && !voice.tourVisitorSpoke && actions.length > 0;
      const timedTypes = new Set(['highlightElement', 'spotlightElement', 'pointToElement', 'compareElements']);
      const visible = new Set((portfolioContext()?.targets || []).filter((target) => target.visible).map((target) => target.id));
      const defer = !voice.responseInFlightAudio && actions.length > 0 && actions.every((action) => timedTypes.has(action.type) &&
        (action.targetIds || [action.targetId]).every((id) => visible.has(id)));
      if (result.ok && !gated && defer && !voice.narrationSegment) {
        voice.narrationSegment = { actions, standalone: true, epoch: aiActionEpoch, revision: interfaceNavigationRevision };
        responses.push({ id: call.id, name: call.name, response: { ok: true, visualScheduled: true, visualApplied: false } });
        continue;
      }
      const applied = result.ok && !gated && !defer ? await runActions(actions) : null;
      if (!pending(entry)) continue;
      if (entry.epoch !== voice.responseFence?.epoch || entry.viewEpoch !== aiActionEpoch || voice.responseFence?.blocked) {
        responses.push({ id: call.id, name: call.name, response: { ok: false, error: 'TURN_CANCELLED' } }); continue;
      }
      const presentationAction = actions.some((item) => item && ((String(item.type || '').startsWith('presentation') && item.type !== 'presentationTourStart') || VISUAL_ACTIONS.has(item.type)));
      if ((applied && presentationAction) || prematureEnd) {
        if (applied && actions.some((item) => item?.type === 'presentationStart')) {
          voice.continuationCount = 0;
          voice.autoPresentation = true;
          voice.autoFinalPending = false;
          voice.autoStartedAt = Date.now();
          voice.openingPhase = state.presentation.stepIndex === 0 ? 0 : 2;
          if (state.presentation.stepIndex === 0) await applyOpeningVisual(state.presentation.projectId);
        }
        voice.presentationActionPending = true;
      }
      if (applied?.ok && !voice.narrationSegment && !voice.responseInFlightAudio &&
          actions.some((action) => ['navigate', 'openProject', 'openProjectFlow', 'openJourneyChapter', 'openContact'].includes(action.type))) {
        const segment = navigationSegment(actions, portfolioContext()?.targets || []);
        if (segment.length) voice.narrationSegment = { actions: segment, standalone: true,
          epoch: aiActionEpoch, revision: interfaceNavigationRevision };
      }
      const routes = actions.filter(Boolean).map((item) => item.route).filter(Boolean);
      const staleStep = applied?.applied?.find((item) => item?.reason === 'stale_step');
      const visualFailure = applied && applied.ok === false;
      const modelResponse = { ...(result.modelResponse || { ok: true }) };
      if (call.name === 'presentPortfolio' && voice.portfolioTour) {
        modelResponse.content = portfolioStepPrompt(voice.portfolioTour.steps[voice.portfolioTour.index], {
          locale: voice.portfolioTour.locale, opening: true,
          progress: 1, total: voice.portfolioTour.steps.length
        });
      }
      responses.push({
        id: call.id,
        name: call.name,
        response: prematureEnd
          ? { ok: true, skipped: true, message: `Presentation remains active at step ${state.presentation.stepIndex}/${state.presentation.totalSteps}. Continue with the next verified node before ending.` }
          : gated
          ? { ok: false, error: 'WAIT_FOR_VISITOR_INTENT' }
          : result.ok && !visualFailure
            ? {
                ...modelResponse,
                ok: true,
                ...(routes.length ? { confirmed: applied?.ok === true, routes } : {}),
                ...(applied?.applied?.length ? { visualApplied: true } : {}),
                ...(staleStep ? { step: state.presentation.stepIndex, totalSteps: state.presentation.totalSteps, message: `Already at step ${state.presentation.stepIndex}/${state.presentation.totalSteps}. Do not repeat this step; narrate it or end the presentation.` } : {})
              }
            : { ok: false, error: visualFailure ? 'VISUAL_ACTION_FAILED' : result.error?.code }
      });
    } catch {
      responses.push({ id: call.id, name: call.name, response: { ok: false, error: 'TOOL_FAILED' } });
    }
  }
  const functionResponses = responses.filter(({ id }) =>
    entries.some((entry) => entry.call.id === id && pending(entry)));
  if (functionResponses.length) sendLive('sendToolResponse', { functionResponses });
  for (const entry of entries) if (pending(entry)) voice.pendingTools.delete(entry.call.id);
}

let pendingVoiceStart;
function startVoice(options) {
  if (pendingVoiceStart) return pendingVoiceStart;
  const starting = connectVoice(options).finally(() => { if (pendingVoiceStart === starting) pendingVoiceStart = null; });
  return pendingVoiceStart = starting;
}

async function connectVoice({ openPanel: shouldOpenPanel = false, skipMicConsent = false, tour = false, recovery = false, muted = false } = {}) {
  if (voice.stopping || state.resetting || state.busy || state.submitting) return false;
  if (voiceIsActive()) {
    if (shouldOpenPanel) openPanel();
    return true;
  }
  if (!state.consent) {
    showConsent(tour ? 'explore' : 'voice');
    return false;
  }
  const intentGeneration = voice.generation;
  if (!state.meta?.voiceGateway && state.aiPausedUntil && Date.now() < state.aiPausedUntil) {
    if (shouldOpenPanel) openPanel();
    const message = friendlyAiMessage(state.aiPauseError);
    if (shouldOpenPanel || !els.panel.hidden) showChatNotice(message);
    else notify(message);
    return false;
  }
  if (!state.ready) {
    if (shouldOpenPanel) {
      await openPanel();
    } else {
      const ready = await init({ silent: true, consentIntent: tour ? 'explore' : 'voice' });
      if (!ready) return false;
    }
    if (!state.ready) return false;
  }
  if (state.meta?.flags?.live_enabled !== true || voiceAllowanceExhausted()) {
    const error = voiceAllowanceExhausted()
      ? { code: 'VOICE_ALLOWANCE_EXHAUSTED', details: voice.allowance }
      : { code: 'UNAVAILABLE' };
    showVoiceError(voiceErrorMessage(error));
    if (!voiceAllowanceExhausted()) setState('error');
    return false;
  }
  if (intentGeneration !== voice.generation) return false;
  if (shouldOpenPanel) openPanel();
  if (!skipMicConsent && sessionStorage.getItem(MIC_CONSENT_STORE) !== '1') {
    const allowed = await showMicConsent();
    if (!allowed || intentGeneration !== voice.generation) return false;
    sessionStorage.setItem(MIC_CONSENT_STORE, '1');
  }
  clearVoiceError();
  voice.starting = true;
  voice.stopping = false;
  voice.muted = muted;
  voice.awaitingReply = false;
  setState('connecting');
  cancelVoiceRecovery();
  const generation = ++voice.generation;
  const lifecycle = new AbortController();
  voice.lifecycle = lifecycle;
  voice.typedTurns = false;
  voice.responseFence = new ResponseFence();
  voice.responseInFlight = false;
  voice.responseInFlightAudio = false;
  voice.deliveryTimers = new Set();
  voice.deliveryHadError = false;
  voice.playbackReceipts = false;
  voice.evidenceHandled = false;
  voice.modelVisual = false;
  const setup = (operation) => boundedVoiceOperation(lifecycle.signal, VOICE_TIMEOUTS.setup, 'SETUP_TIMEOUT', operation);
  const gateway = state.meta?.voiceGateway === true;
  voice.gateway = gateway;
  voice.startedAt = Date.now();
  voice.startPhase = 'token';
  voice.endReason = null;
  voice.socketCloseCode = null;
  voice.socketCloseReason = '';
  voice.socketOpen = false;
  voice.outputObserved = false;
  voice.lastContextDiagnosticAt = 0;
  voice.lastSelectionDiagnosticAt = 0;
  voice.turnId = randomId(12);
  voice.lastTotals = { text: 0, audioIn: 0, audioOut: 0, thoughts: 0 };
  voice.usage = null;
  voice.usageSamples = [];
  voice.lastPromptTotal = 0;
  voice.contextTokens = 0;
  voice.inputTpm = 0;
  voice.peakInputTpm = 0;
  voice.tokenPressure = 'normal';
  voice.lastTokenDiagnosticAt = 0;
  voice.lastContextSentAt = 0;
  voice.userText = '';
  voice.assistantText = '';
  voice.userDraftId = null;
  voice.assistantDraftId = null;
  voice.tourPromptSent = false;
  voice.tourActive = tour;
  voice.tourVisitorSpoke = false;
  voice.playbackStarted = false;
  voice.playbackLead = PLAYBACK_MIN_LEAD;
  voice.playbackUnderruns = 0;
  voice.chunksSinceUnderrun = 0;
  voice.presentationActionPending = false;
  voice.contextPending = false;
  voice.lastContextRevision = -1;
  voice.continuationCount = 0;
  voice.toolQueue = Promise.resolve();
  voice.pendingTools = new Map();
  voice.autonomousTurn = false;
  voice.resumeGraceUntil = 0;
  cancelPresentationContinuation();
  voice.tourPrompt = tour
    ? (state.locale === 'fr'
      ? "Commence comme une personne, pas comme un présentateur. Présente-toi en une phrase, puis pose une vraie question sur ce qui amène la personne dans le portfolio de Nour. N’énumère pas les fonctionnalités, n’explique pas l’interface et ne mentionne pas que l’expérience est en direct, interactive ou personnalisée. Ne commence pas encore à présenter. Après la réponse, choisis la direction la plus pertinente à partir des connaissances du portfolio et commence naturellement, sans visite rigide ni script."
      : "Start like a person, not a presenter. Introduce yourself in one sentence, then ask one genuine question about what brought the person to Nour's portfolio. Do not list features, explain the interface, or mention that the experience is live, interactive or personalized. Do not start presenting yet. After the answer, choose the most relevant direction from the portfolio knowledge and begin naturally, without a rigid tour or script.")
    : '';
  try {
    voice.startPhase = 'microphone';
    const mic = await boundedVoiceOperation(lifecycle.signal, VOICE_TIMEOUTS.microphone, 'MICROPHONE_TIMEOUT',
      () => navigator.mediaDevices.getUserMedia(micConstraints()), (stream) => stream.getTracks().forEach((track) => track.stop()));
    if (generation !== voice.generation) {
      for (const track of mic.getTracks()) track.stop();
      return false;
    }
    voice.mic = mic;
    for (const track of mic.getAudioTracks()) track.enabled = !voice.muted;
    voice.micSettings = readMicSettings(voice.mic);
    voice.speechGate = new SpeechGate();
    voice.speechGate.beginSession(Date.now(), { calibrationMs: 350 });
    voice.audioStreamEndSent = false;
    voice.lastInterruptionAt = 0;
    voice.interruptionSource = '';
    attachMicTrackEnd(voice.mic);
    voice.inputContext = new AudioContext({ latencyHint: 'interactive' });
    voice.outputContext = new AudioContext({ latencyHint: 'interactive' });
    voice.outputContext.onstatechange = () => { if (voice.outputContext?.state === 'running') resumeAudioContexts(); };
    await setup(() => setupInputGraph(generation));
    if (generation !== voice.generation) return false;
    voice.startPhase = 'token';
    const token = await setup(() => api(gateway ? '/api/live/gateway-ticket' : '/api/live/token', {
      method: 'POST',
      signal: lifecycle.signal,
      body: JSON.stringify({ sessionId: state.sessionId, locale: conversationLocale(), portfolioContext: portfolioContext() })
    }));
    if (generation !== voice.generation) {
      if (gateway) return false;
      try {
        await fetch(resolveApi('/api/live/end'), {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-prototype-key': state.key, 'x-owner-token': state.owner },
          body: JSON.stringify({ sessionId: token.sessionId, reservationId: token.reservationId, reason: 'start_aborted' })
        });
      } catch {}
      return false;
    }
    state.sessionId = token.sessionId;
    if (gateway) setVoiceAllowance(token);
    voice.reservationId = token.reservationId;
    voice.tokenLimits = tokenLimitsFromResponse(token);
    localStorage.setItem(STORE.session, state.sessionId);
    const micSettings = voice.micSettings || {};
    liveDiagnostic('microphone_settings', {
      echoCancellation: micSettings.echoCancellation ?? null,
      noiseSuppression: micSettings.noiseSuppression ?? null,
      autoGainControl: micSettings.autoGainControl ?? null,
      sampleRate: micSettings.sampleRate ?? null,
      channelCount: micSettings.channelCount ?? null,
      worklet: Boolean(voice.micNode)
    });
    const transport = await setup(() => gateway ? import('./voice-gateway.js?v=7') : import('./vendor/genai.js'));
    if (generation !== voice.generation) return false;
    voice.active = true;
    voice.startPhase = 'connect';
    let liveSession;
    const callbacks = {
        onopen: () => {
          if (generation !== voice.generation || !voice.active) return;
          setState('listening');
          lastLiveContext = '';
          voice.socketOpen = true;
          voice.startPhase = 'connected';
          if (voice.playbackReceipts) { try { voice.session.sendDelivery(true); } catch {} }
        },
        onmessage: async (message) => {
          if (generation !== voice.generation || !voice.active) return;
          for (const id of message.toolCallCancellation?.ids || []) voice.pendingTools.delete(id);
          if (message.serverContent || message.toolCall || message.voiceActivity || message.voiceActivityDetectionSignal) touchVoiceActivity();
          if (message.setupComplete) { setState('listening'); lastLiveContext = ''; sendLiveContextUpdate(true, { kind: 'initial' }); void sendTourPromptIfNeeded(); }
          const activity = normalizeVoiceActivity(message);
          if (activity) handleProviderVoiceActivity(activity);
          if (message.serverContent?.interrupted) handleProviderInterrupted();
          const suppressed = voice.responseFence.blocked;
          if (!suppressed && (message.serverContent?.modelTurn || message.serverContent?.outputTranscription || message.toolCall)) voice.responseInFlight = true;
          if (message.serverContent?.inputTranscription?.text) {
            if (!voice.userText) voice.evidenceRevision = interfaceNavigationRevision;
            const now = Date.now();
            const confirmedSpeech = voice.userSpeaking
              || (voice.lastInterruptionAt && now - voice.lastInterruptionAt < 3000)
              || (voice.userSpeechStartedAt && now - voice.userSpeechStartedAt < 3000);
            if (confirmedSpeech) {
              voice.visitorActivityAt = now;
              flushLiveContextIfDirty();
              voice.tourVisitorSpoke = true;
            }
            voice.userText += message.serverContent.inputTranscription.text;
            appendVoiceTranscript('user', message.serverContent.inputTranscription.text);
            const detectedLocale = resolveConversationLocale({
              message: voice.userText, previous: state.conversationLocale, server: state.locale
            });
            if (detectedLocale !== state.conversationLocale) {
              state.conversationLocale = detectedLocale;
              receptionistUi?.refresh();
            }
          }
          if (!suppressed && message.serverContent?.outputTranscription?.text) {
            voice.narrationNudges = 0;
            voice.assistantText += message.serverContent.outputTranscription.text;
            if (!voice.pendingTyped?.accepted) appendVoiceTranscript('assistant', message.serverContent.outputTranscription.text);
          }
          for (const part of suppressed ? [] : message.serverContent?.modelTurn?.parts || []) {
            if (part.inlineData?.data) {
              prepareVoiceEvidence();
              voice.responseInFlightAudio = true;
              voice.awaitingReply = false;
              voice.outputObserved = true;
              if (gateway) {
                try { playAudio(part.inlineData.data, part.inlineData.mimeType); }
                catch { voice.deliveryHadError = true; voice.session?.notePlaybackError(); }
              } else {
                playAudio(part.inlineData.data, part.inlineData.mimeType);
              }
              setState('speaking');
            }
          }
          if (message.usageMetadata) { voice.usage = message.usageMetadata; noteLiveUsage(message.usageMetadata); }
          if (message.serverContent?.turnComplete) {
            if (!suppressed) acknowledgePlayedSegment(message.playbackReceipt);
            voice.deliveryHadError = false;
            if (voice.narrationSegment?.standalone) voice.narrationSegment = null;
            voice.evidenceHandled = false;
            voice.modelVisual = false;
            voice.responseFence.complete();
            voice.responseInFlight = false;
            voice.responseInFlightAudio = false;
            voice.pendingTools.clear();
            voice.awaitingReply = false;
            const finalText = voice.assistantText;
            setState('listening');
            const persisted = await persistVoiceTurn();
            if (generation !== voice.generation) return;
            if (persisted) voice.turnId = randomId(12);
            if (voice.contextPending) { voice.contextPending = false; sendLiveContextUpdate(true, { kind: 'state' }); }
            if (!suppressed && !voice.presentationResume) {
              if (voice.autoPresentation) scheduleAutoPresentation(finalText);
              else schedulePresentationContinuation(finalText);
            }
          }
          if (message.toolCall) await handleLiveTool(message.toolCall);
        },
        onerror: async (event) => {
          if (generation !== voice.generation) {
            if (!voice.stopping) liveDiagnostic('replacement_ignored', { callback: 'onerror', staleGeneration: generation });
            return;
          }
          if (!voice.active) return;
          voice.endReason = 'provider_error';
          liveDiagnostic('provider_error', {
            errorName: String(event?.name || '').slice(0, 64),
            errorCode: String(event?.code || '').slice(0, 64)
          });
          pausePresentationForVoiceEnd();
          await stopVoice();
          setState('error');
          showVoiceError(voiceErrorMessage({ code: 'PROVIDER_ERROR' }));
        },
        onclose: async (event) => {
          if (generation !== voice.generation) {
            if (!voice.stopping) liveDiagnostic('replacement_ignored', { callback: 'onclose', staleGeneration: generation });
            return;
          }
          if (!voice.active) return;
          const closeCode = Number(event?.code || voice.socketCloseCode) || 1006;
          const closeReason = String(event?.reason || voice.socketCloseReason || '').slice(0, 120);
          const quotaClose = isQuotaCloseReason(closeReason);
          voice.endReason = quotaClose ? 'provider_quota' : 'provider_close';
          liveDiagnostic(quotaClose ? 'provider_quota' : 'provider_close', {
            closeCode,
            closeReason,
            closeWasClean: typeof event?.wasClean === 'boolean' ? event.wasClean : null
          });
          pausePresentationForVoiceEnd();
          await stopVoice();
          setState('error');
          const code = event.gateway?.code || (quotaClose ? 'PROVIDER_QUOTA'
            : [1006, 1011, 4000, 4001].includes(closeCode) ? 'TRANSPORT_ERROR' : 'DISCONNECTED');
          if (!recovery && scheduleVoiceRecovery(code, voice.muted)) clearVoiceError();
          else showVoiceError(voiceErrorMessage({ code, details: event.gateway, message: closeReason }));
        },
        onstatus: (status) => {
          if (generation !== voice.generation) return;
          if (status.typedTurns === 1) voice.typedTurns = true;
          if (status.playbackReceipts === 1) voice.playbackReceipts = true;
          if (status.typedId && status.typedId === voice.pendingTyped?.id) {
            if (status.typedStatus === 'accepted') {
              voice.pendingTyped.accepted = true;
              voice.pendingTyped.attempt.liveAccepted = true;
              voice.awaitingReply = true;
              updatePill();
            } else {
              if (status.typedStatus === 'completed' && status.playbackReceipt) acknowledgePlayedSegment(status.playbackReceipt);
              voice.pendingTyped.resolve(status);
            }
          }
          setVoiceAllowance(status);
          onPresentationResumeStatus(status);
        },
        ondiagnostic: (trace) => liveDiagnostic('gateway_path', { ...trace, sessionId: token.sessionId })
    };
    if (gateway) {
      voice.session = transport.openVoiceGateway(API_BASE, token, callbacks);
      liveSession = await setup(() => voice.session.ready);
    } else {
      const ai = new transport.GoogleGenAI({ apiKey: token.token, httpOptions: { apiVersion: 'v1alpha' } });
      const restoreSocket = installSocketDiagnostics();
      try {
        liveSession = await ai.live.connect({ model: token.model, config: token.config, callbacks });
      } finally {
        restoreSocket();
      }
    }
    if (generation !== voice.generation) {
      try { liveSession.close(); } catch {}
      if (gateway) return false;
      liveDiagnostic('start_aborted', { phase: 'replaced', staleGeneration: generation });
      try {
        await fetch(resolveApi('/api/live/end'), {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-prototype-key': state.key, 'x-owner-token': state.owner },
          body: JSON.stringify({ sessionId: token.sessionId, reservationId: token.reservationId, reason: 'start_aborted' })
        });
      } catch {}
      return false;
    }
    voice.session = liveSession;
    voice.startPhase = 'connected';
    if (gateway) sendLiveContextUpdate(true, { kind: 'initial' });
    void sendTourPromptIfNeeded();
    const expiresAt = Date.parse(token.expiresAt);
    if (Number.isFinite(expiresAt)) {
      voice.expiryTimer = setTimeout(async () => {
        if (generation !== voice.generation) {
          if (!voice.stopping) liveDiagnostic('replacement_ignored', { callback: 'expiry', staleGeneration: generation });
          return;
        }
        if (!voice.active) return;
        voice.endReason = 'token_expired';
        liveDiagnostic('token_expired', { expiresAt });
        pausePresentationForVoiceEnd();
        await stopVoice();
        setState('error');
        showVoiceError(state.locale === 'fr'
          ? (state.presentation.active ? 'La session vocale a pris fin. La présentation est en pause; continuez en texte ou relancez la voix.' : 'La session vocale a pris fin. Relancez la voix pour continuer.')
          : (state.presentation.active ? 'The voice session ended. The presentation is paused; continue in text or restart voice.' : 'The voice session ended. Start voice again to continue.'));
      }, Math.max(1000, expiresAt - Date.now()));
    }
    voice.micSource = voice.inputContext.createMediaStreamSource(voice.mic);
    connectMicSource(voice.micSource);
    if (gateway) liveSession.noteMicGraph();
    resumeAudioContexts();
    startInactivityWatch();
    startOrbAnimation();
    setState('listening');
    return true;
  } catch (error) {
    if (generation !== voice.generation) return false;
    liveDiagnostic('init_failed', {
      phase: voice.startPhase || 'unknown',
      errorName: String(error?.name || '').slice(0, 64),
      errorCode: String(error?.code || '').slice(0, 64),
      status: Number(error?.status) || null
    });
    voice.endReason = 'start_aborted';
    await stopVoice();
    if (error?.code === 'CONSENT_REQUIRED') {
      state.sessionConsentRequired = true;
      showConsent();
      return false;
    }
    setState('error');
    if (error?.code === 'VOICE_ALLOWANCE_EXHAUSTED') {
      setVoiceAllowance({ ...error.details, remainingMs: 0, ended: true });
    }
    if (!recovery && gateway && voice.startPhase !== 'microphone' && scheduleVoiceRecovery(error?.code, voice.muted)) clearVoiceError();
    else showVoiceError(voiceErrorMessage(error));
    return false;
  } finally {
    if (generation === voice.generation) voice.starting = false;
  }
}

function setVoiceAllowance(status) {
  if (!Number.isFinite(status.remainingMs) || !Number.isFinite(status.resetsAt)) return;
  voice.allowance = { remainingMs: status.remainingMs, resetsAt: status.resetsAt };
  updateVoiceAllowance();
  updatePill();
}

async function sendTourPromptIfNeeded() {
  if (!canSendLive() || !voice.tourPrompt || voice.tourPromptSent) return;
  voice.tourPromptSent = true;
  sendLive('sendClientContent', { turns: voice.tourPrompt, turnComplete: true });
}

function endVoiceOnPageHide() {
  cancelVoiceRecovery();
  resolveMicConsent(false);
  if (!voice.active && !voice.starting) { voice.generation++; return; }
  if (voice.gateway) {
    voice.endReason = 'page_hidden';
    void endLiveSession();
    return;
  }
  voice.endReason = 'page_hidden';
  cancelVoiceRecovery();
  liveDiagnostic('session_end_requested', { reason: 'page_hidden' });
  voice.generation += 1;
  voice.starting = false;
  const sessionId = state.sessionId;
  const reservationId = voice.reservationId;
  const usage = usageDelta();
  const userText = voice.userText.trim();
  const assistantText = voice.assistantText.trim();
  const observedOutput = Boolean(voice.outputObserved);
  if (!voice.gateway && sessionId && reservationId && (usage || userText || assistantText || observedOutput)) {
    try {
      const turnId = voice.turnId || randomId(12);
      fetch(resolveApi('/api/live/turn'), {
        method: 'POST',
        keepalive: true,
        headers: {
          'content-type': 'application/json',
          'x-prototype-key': state.key,
          'x-owner-token': state.owner
        },
        body: JSON.stringify({
          sessionId,
          turnId,
          reservationId,
          locale: state.locale,
          userText: userText || (usage || observedOutput ? '[voice turn]' : ''),
          assistantText: assistantText || (usage || observedOutput ? '[voice response]' : ''),
          usage: usage || undefined,
          observedOutput
        })
      }).catch(() => {});
    } catch {}
  }
  voice.active = false;
  voice.resumeGraceUntil = 0;
  voice.visitorActivityAt = 0;
  voice.autoPresentation = false;
  voice.autoFinalPending = false;
  voice.autoStartedAt = 0;
  voice.narrationNudges = 0;
  stopInactivityWatch();
  cancelPresentationContinuation();
  window.NourOS?.cancelPresentationActions?.();
  state.presentation = { active: false, projectId: null, nodeId: null, paused: false, stepIndex: 0, totalSteps: 0, label: '' };
  window.NourOS?.applyPresentationAction?.({ type: 'presentationEnd' });
  try { voice.session?.close(); } catch {}
  voice.session = null;
  for (const track of voice.mic?.getTracks?.() || []) track.stop();
  voice.mic = null;
  setState('idle');
  if (!voice.gateway && sessionId) {
    try {
      fetch(resolveApi('/api/live/end'), {
        method: 'POST',
        keepalive: true,
        headers: {
          'content-type': 'application/json',
          'x-prototype-key': state.key,
          'x-owner-token': state.owner
        },
        body: JSON.stringify({ sessionId, reservationId, reason: 'page_hidden' })
      }).catch(() => {});
    } catch {}
  }
}
window.addEventListener('pagehide', endVoiceOnPageHide);

async function stopVoice() {
  if (voice.stopping) return;
  const wasActive = voice.active;
  const gateway = voice.gateway;
  const endReason = voice.endReason || 'client_end';
  const sessionId = state.sessionId;
  const reservationId = voice.reservationId;
  const stopGeneration = ++voice.generation;
  voice.lifecycle?.abort();
  voice.lifecycle = null;
  pendingVoiceStart = null;
  resolveMicConsent(false);
  voice.stopping = true;
  voice.active = false;
  voice.socketOpen = false;
  cancelVoiceRecovery();
  voice.starting = false;
  updatePill();
  for (const track of voice.mic?.getTracks?.() || []) track.stop();
  const gatewayClose = gateway ? voice.session?.close() : null;
  if (gateway) voice.session = null;
  if (wasActive) await persistVoiceTurn();
  clearVisualTimers();
  voice.visitorActivityAt = 0;
  voice.autoPresentation = false;
  voice.autoFinalPending = false;
  voice.autoStartedAt = 0;
  voice.openingPhase = 0;
  stopInactivityWatch();
  cancelPresentationContinuation();
  if (voice.expiryTimer) { clearTimeout(voice.expiryTimer); voice.expiryTimer = null; }
  stopOrbAnimation();
  const hadPlayback = voice.sources.length > 0;
  stopPlayback(20, 'voice_end');
  if (voice.micSource) { try { voice.micSource.disconnect(); } catch {} voice.micSource = null; }
  if (voice.micNode) {
    try { voice.micNode.port.close(); } catch {}
    try { voice.micNode.disconnect(); } catch {}
    voice.micNode = null;
  }
  for (const filter of voice.micFilters) { try { filter.disconnect(); } catch {} }
  voice.micFilters = [];
  if (voice.silentGain) { try { voice.silentGain.disconnect(); } catch {} voice.silentGain = null; }
  if (voice.analyser) { try { voice.analyser.disconnect(); } catch {} voice.analyser = null; }
  if (voice.processor) { voice.processor.disconnect(); voice.processor = null; }
  if (voice.mic) { for (const track of voice.mic.getTracks()) track.stop(); voice.mic = null; }
  if (hadPlayback) await new Promise((resolve) => setTimeout(resolve, 40));
  if (voice.session) { try { voice.session.close(); } catch {} voice.session = null; }
  if (voice.inputContext) { try { await voice.inputContext.close(); } catch {} voice.inputContext = null; }
  if (voice.outputContext) { try { await voice.outputContext.close(); } catch {} voice.outputContext = null; }
  voice.playbackUnderruns = 0;
  voice.wasHidden = false;
  voice.speechGate?.reset();
  voice.speechGate = null;
  voice.micSettings = null;
  voice.audioStreamEndSent = false;
  voice.lastInterruptionAt = 0;
  voice.interruptionSource = '';
  voice.userSpeaking = false;
  voice.lastLevel = 0;
  finalizeVoiceDrafts();
  voice.userText = '';
  voice.assistantText = '';
  voice.tourPrompt = '';
  voice.tourPromptSent = false;
  voice.tourActive = false;
  voice.tourVisitorSpoke = false;
  if (gateway) {
    const terminal = await boundedVoiceOperation(undefined, 4000, 'CLOSE_UNCONFIRMED', () => gatewayClose).catch(() => null);
    if (terminal && voice.generation === stopGeneration) setVoiceAllowance(terminal);
  }
  if (sessionId && !gateway) {
    liveDiagnostic('session_end_requested', { reason: endReason });
    try {
      await api('/api/live/end', {
        method: 'POST',
        body: JSON.stringify({ sessionId, reservationId, reason: endReason })
      });
    } catch {}
  }
  if (voice.generation === stopGeneration) {
    voice.reservationId = null;
    voice.endReason = null;
    voice.stopping = false;
    setState('idle');
  }
}

function startOrbAnimation() {
  stopOrbAnimation();
  if (!voice.analyser || !els.pill || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const data = new Uint8Array(voice.analyser.fftSize);
  const tick = () => {
    if (!voice.analyser || !voice.active || !els.pill) {
      voice.orbFrame = null;
      els.pill?.style.setProperty('--orb-level', '0');
      return;
    }
    voice.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let index = 0; index < data.length; index += 1) {
      const value = (data[index] - 128) / 128;
      sum += value * value;
    }
    const rms = Math.sqrt(sum / data.length);
    const target = Math.min(1, Math.max(0, rms * 9));
    voice.orbLevel = voice.orbLevel * 0.72 + target * 0.28;
    els.pill.style.setProperty('--orb-level', voice.orbLevel.toFixed(3));
    voice.orbFrame = requestAnimationFrame(tick);
  };
  tick();
}

function stopOrbAnimation() {
  if (voice.orbFrame) cancelAnimationFrame(voice.orbFrame);
  voice.orbFrame = null;
  voice.orbLevel = 0;
  els.pill?.style.setProperty('--orb-level', '0');
}

function waitForNour() {
  if (window.NourOS) {
    nour = window.NourOS;
    lastRoute = routePathFromStatus(nour.getStatus?.()) || null;
    interfaceContext.route = lastRoute || '';
    nour.subscribe?.(onNourState);
    updateContext();
    return;
  }
  setTimeout(waitForNour, 120);
}

export function mountCompanion() {
  if (mounted) return;
  mount();
  waitForNour();
}
