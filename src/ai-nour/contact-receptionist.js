import { resolveApiBase } from './api-destination.js?v=1';
import { createReceptionistController } from './receptionist-ui.js?v=10';
import { getSiteLocale } from '../i18n/site-locale.js?v=6';

const OWNER_KEY = 'ainour:contact-owner';
const SESSION_KEY = 'ainour:contact-session';
const TASK_KEY = 'ainour:contact-receptionist-task';

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const deviceTest = new URLSearchParams(location.search).get('ainour-device-test') === '1';
const API_BASE = resolveApiBase({
  search: location.search,
  local,
  deviceTest,
  currentOrigin: location.origin,
  defaultBase: local ? 'http://127.0.0.1:8789' : 'https://api.nourchkair.com'
});

function mountStylesheet() {
  if (document.querySelector('link[data-ainour-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./companion.css?v=51', import.meta.url).href;
  link.dataset.ainourCss = '1';
  document.head.appendChild(link);
}

function idFactory() {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((value) => value.toString(16).padStart(2, '0')).join('');
}

function localAvailability() {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto';
  const format = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: timezone
  });
  const day = new Date();
  day.setDate(day.getDate() + 1);
  while ([0, 6].includes(day.getDay())) day.setDate(day.getDate() + 1);
  day.setHours(10, 0, 0, 0);
  const slots = [0, 4].map((hourOffset) => {
    const start = new Date(day.getTime() + hourOffset * 3_600_000);
    const end = new Date(start.getTime() + 20 * 60_000);
    return {
      startUtc: start.getTime(),
      endUtc: end.getTime(),
      timezone,
      localTime: format.format(start),
      localEndTime: format.format(end)
    };
  });
  return { timezone, durationMinutes: 20, meet: false, suspended: false, slots };
}

async function requestJson(path, { method = 'GET', body, ownerToken = '' } = {}) {
  if (!API_BASE) throw Object.assign(new Error('API unavailable'), { code: 'UNAVAILABLE' });
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      cache: 'no-store',
      credentials: 'omit',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(ownerToken ? { 'x-owner-token': ownerToken } : {})
      }
    });
  } catch (cause) {
    throw Object.assign(new Error('Network error'), { code: 'NETWORK_ERROR', cause });
  }
  const text = await response.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch {}
  if (!response.ok) {
    const error = new Error(data?.error?.message || `HTTP ${response.status}`);
    error.status = response.status;
    error.code = data?.error?.code || null;
    throw error;
  }
  return data;
}

export function mountContactReceptionist() {
  const panel = document.getElementById('contactPanel');
  const workflow = document.getElementById('contactWorkflow');
  const status = document.getElementById('contactWorkflowStatus');
  const root = document.getElementById('contactReceptionist');
  if (!panel || !workflow || !status || !root) return null;
  if (workflow.dataset.mounted === 'true') return null;
  workflow.dataset.mounted = 'true';
  mountStylesheet();

  let ownerToken = '';
  let sessionId = '';
  let opening = false;
  let dismissed = false;
  let defaultOpened = false;
  let messageSource = () => [];
  try {
    ownerToken = sessionStorage.getItem(OWNER_KEY) || '';
    sessionId = sessionStorage.getItem(SESSION_KEY) || '';
  } catch {}
  if (!ownerToken || !sessionId) {
    ownerToken = '';
    sessionId = '';
  }

  function say(english, french) {
    return getSiteLocale() === 'fr' ? french : english;
  }

  function showStatus(message = '') {
    status.textContent = message;
    status.hidden = !message;
  }

  function messageFor(error) {
    if (error?.code === 'NETWORK_ERROR') return say(
      'I couldn’t connect to the contact service. Please try again, or use LinkedIn.',
      'Je n’ai pas pu joindre le service de contact. Réessayez ou utilisez LinkedIn.'
    );
    return say(
      'Direct booking and messages are temporarily unavailable. Please try again later, or use LinkedIn.',
      'La réservation et les messages directs sont temporairement indisponibles. Réessayez plus tard ou utilisez LinkedIn.'
    );
  }

  function setOpening(value) {
    opening = value;
    panel.querySelectorAll('[data-contact-switch]').forEach((button) => { button.disabled = value; });
  }

  async function createSession() {
    const result = await requestJson('/api/contact/session', {
      method: 'POST',
      body: { locale: getSiteLocale() }
    });
    if (typeof result.ownerToken !== 'string' || result.ownerToken.length < 16
      || typeof result.session?.id !== 'string' || result.session.id.length < 8) {
      throw Object.assign(new Error('Invalid contact session'), { code: 'INVALID_SESSION' });
    }
    ownerToken = result.ownerToken;
    sessionId = result.session.id;
    try {
      sessionStorage.setItem(OWNER_KEY, ownerToken);
      sessionStorage.setItem(SESSION_KEY, sessionId);
    } catch {}
  }

  async function ensureSession() {
    if (ownerToken && sessionId) return;
    await createSession();
  }

  async function receptionistApi(path, options = {}) {
    const isAppointmentList = path === '/api/crm/appointments';
    const mappedPath = isAppointmentList
      ? '/api/contact/appointments'
      : path.replace(/^\/api\/crm\//, '/api/contact/');
    const method = isAppointmentList ? 'POST' : (options.method || 'GET');
    if (local && mappedPath === '/api/contact/availability') return localAvailability();
    let body;
    if (isAppointmentList) {
      body = { sessionId };
    } else if (options.body !== undefined) {
      try { body = JSON.parse(options.body); } catch { body = {}; }
      body.sessionId ||= sessionId;
      if (mappedPath === '/api/contact/confirmations' && body.details
        && ['inquiry', 'booking'].includes(body.action)) {
        body.details.submissionAccepted = true;
      }
    }
    return requestJson(mappedPath, { method, body, ownerToken });
  }

  const receptionist = createReceptionistController({
    root,
    api: receptionistApi,
    getSessionId: () => sessionId,
    getLocale: getSiteLocale,
    getMessages: () => messageSource(),
    idFactory,
    storageKey: TASK_KEY,
    idPrefix: 'contactReceptionist',
    contactMode: true
  });

  function setSwitch(workflowName) {
    panel.querySelectorAll('[data-contact-switch]').forEach((button) => {
      const active = button.dataset.contactSwitch === workflowName;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
  }

  async function begin(workflowName) {
    if (!['booking', 'inquiry'].includes(workflowName) || opening || receptionist.isBusy()) return;
    setSwitch(workflowName);
    setOpening(true);
    showStatus('');
    try {
      await ensureSession();
      if (!receptionist.open(workflowName)) throw Object.assign(new Error('Workflow unavailable'), { code: 'UNAVAILABLE' });
    } catch (error) {
      showStatus(messageFor(error));
    } finally {
      setOpening(false);
    }
  }

  async function ensureDefaultForm() {
    if (defaultOpened || dismissed || document.body.dataset.mode !== 'contact' || opening || receptionist.isBusy()) return;
    if (!workflow.hidden && root.querySelector('form')) return;
    defaultOpened = true;
    workflow.hidden = false;
    await begin('inquiry');
  }

  async function ensureContactMode() {
    if (document.body.dataset.mode === 'contact') return true;
    try { await window.NourOS?.navigateTo?.('contact'); } catch { return false; }
    return document.body.dataset.mode === 'contact';
  }

  async function waitForIdle(timeoutMs = 2500) {
    const deadline = Date.now() + timeoutMs;
    while ((opening || receptionist.isBusy()) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return !opening && !receptionist.isBusy();
  }

  async function openFromAssistant(workflowName, prefill = null) {
    if (!['inquiry', 'booking'].includes(workflowName)) return false;
    if (!await waitForIdle()) return false;
    defaultOpened = true;
    dismissed = false;
    workflow.hidden = false;
    setSwitch(workflowName);
    if (!await ensureContactMode()) return false;
    setOpening(true);
    showStatus('');
    try {
      await ensureSession();
      const options = prefill && typeof prefill === 'object' ? { prefill } : {};
      return receptionist.open(workflowName, options) === true;
    } catch (error) {
      showStatus(messageFor(error));
      return false;
    } finally {
      setOpening(false);
    }
  }

  async function applyBookingField(field, value) {
    if (!await ensureContactMode() || workflow.hidden) return false;
    setSwitch('booking');
    return receptionist.applyBookingField(field, value) === true;
  }

  async function showAvailability(value) {
    if (!await ensureContactMode()) return false;
    defaultOpened = true;
    dismissed = false;
    workflow.hidden = false;
    setSwitch('booking');
    if (!await waitForIdle()) return false;
    return receptionist.showAvailability(value) === true;
  }

  async function selectMeetingSlot(value) {
    if (!await ensureContactMode()) return false;
    workflow.hidden = false;
    setSwitch('booking');
    if (!await waitForIdle()) return false;
    return receptionist.selectMeetingSlot(value) === true;
  }

  async function dismissFromAssistant() {
    if (!await ensureContactMode()) return false;
    receptionist.dismiss();
    workflow.hidden = true;
    dismissed = true;
    showStatus('');
    return true;
  }

  window.NourContact = {
    open: openFromAssistant,
    setMessageSource(source) {
      messageSource = typeof source === 'function' ? source : () => [];
    },
    applyBookingField,
    showAvailability,
    selectMeetingSlot,
    dismiss: dismissFromAssistant
  };

  panel.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-contact-switch]');
    if (!trigger || opening || receptionist.isBusy()) return;
    const selectedWorkflow = trigger.dataset.contactSwitch;
    if (!['booking', 'inquiry'].includes(selectedWorkflow)) return;
    dismissed = false;
    workflow.hidden = false;
    showStatus('');
    void begin(selectedWorkflow);
  });


  document.addEventListener('site:locale-change', () => receptionist.refresh());
  const modeObserver = new MutationObserver(() => {
    if (document.body.dataset.mode === 'contact') void ensureDefaultForm();
  });
  modeObserver.observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
  if (document.body.dataset.mode === 'contact') void ensureDefaultForm();

  const rootObserver = new MutationObserver(() => {
    if (!root.hidden || opening) return;
    workflow.hidden = true;
  });
  rootObserver.observe(root, { attributes: true, attributeFilter: ['hidden'] });

  if (sessionId && ownerToken) {
    let storedTask = null;
    try { storedTask = JSON.parse(sessionStorage.getItem(TASK_KEY) || 'null'); } catch {}
    if (storedTask?.sessionId === sessionId && storedTask.submissionStarted === true) {
      workflow.hidden = false;
    }
    receptionist.restore();
  }
  return receptionist;
}
