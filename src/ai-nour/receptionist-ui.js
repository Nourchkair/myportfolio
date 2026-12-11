import {
  formatReceptionistTime,
  prefillInquiryFromConversation,
  retryReceptionistOperation,
  tokenFreeReceptionistTask
} from './receptionist-ux.js';
import { buildAppointmentIcs } from './receptionist-calendar.js?v=1';

const TASK_STORE = 'ainour:receptionist-task';
const MAX_HORIZON_MS = 14 * 86_400_000;
const AVAILABILITY_FROM_BUFFER_MS = 60_000;
const VALID_WORKFLOWS = new Set(['inquiry', 'booking', 'manage']);
const VALID_ACTIONS = new Set(['inquiry', 'booking', 'reschedule', 'cancel']);
const VALID_STAGES = new Set([
  'inquiry-form', 'booking-form', 'preparing', 'review', 'resume-review', 'loading-slots', 'slots',
  'availability-unavailable', 'loading-appointments', 'appointments', 'appointment-detail', 'recovery-request', 'recovery-code',
  'submitting', 'outcome'
]);
const INQUIRY_TYPES = ['general', 'consulting', 'recruitment', 'partnership', 'media', 'other'];
const PREFILL_FIELDS = ['fullName', 'email', 'organization', 'summary'];
const BOOKING_STEPS = ['fullName', 'email', 'organization'];
const BOOKING_FIELD_COPY = {
  fullName: {
    en: 'What name should the meeting be under?',
    fr: 'À quel nom le rendez-vous doit-il être réservé ?',
    hintEn: 'Check the exact spelling, especially if you said it aloud.',
    hintFr: 'Vérifiez l’orthographe exacte, surtout si vous l’avez dit à voix haute.'
  },
  email: {
    en: 'Which email should receive the meeting details?',
    fr: 'Quel courriel doit recevoir les détails du rendez-vous ?',
    hintEn: 'Check every character. Speech recognition can mishear email addresses.',
    hintFr: 'Vérifiez chaque caractère. La reconnaissance vocale peut mal entendre les adresses courriel.'
  },
  organization: {
    en: 'Which company or organization are you with? This one is optional.',
    fr: 'Pour quelle entreprise ou organisation travaillez-vous ? Cette étape est facultative.',
    hintEn: 'You can skip this step.',
    hintFr: 'Vous pouvez passer cette étape.'
  }
};

function hasExtractedInquiryDetails(value) {
  return Boolean(value && PREFILL_FIELDS.some((key) => typeof value[key] === 'string' && value[key].trim()));
}

export function createReceptionistController({ root, api, getSessionId, getLocale, getMessages, getCapabilities, idFactory, storageKey = TASK_STORE, idPrefix = 'ainourReceptionist', contactMode = false }) {
  let task = null;
  let confirmation = null;
  let appointments = [];
  let availability = null;
  let completedAppointment = null;
  let recovery = null;
  let busy = false;
  let expiryTimer = null;
  let focusGuidedField = false;

  const locale = () => getLocale?.() === 'fr' ? 'fr' : 'en';
  const fr = () => locale() === 'fr';
  const say = (english, french) => fr() ? french : english;
  const recoveryAvailable = () => getCapabilities?.()?.appointmentRecoveryAvailable === true;
  const rootElement = root;
  const titleId = `${idPrefix}Title`;
  const expiryId = `${idPrefix}Expiry`;

  function setStatus(message = '', kind = 'info') {
    if (!task) return;
    task.statusMessage = message;
    task.statusKind = kind;
  }

  function persistenceAllowed() {
    if (!task || task.recoveryFlow || task.stage === 'recovery-request' || task.stage === 'recovery-code') return false;
    return task.workflow === 'manage' || task.submissionStarted === true;
  }

  function saveTask() {
    if (!task || !persistenceAllowed()) {
      try { sessionStorage.removeItem(storageKey); } catch {}
      return;
    }
    task.sessionId = getSessionId?.() || task.sessionId || '';
    try { sessionStorage.setItem(storageKey, JSON.stringify(tokenFreeReceptionistTask(task))); } catch {}
  }

  function clearExpiry() {
    if (expiryTimer) clearTimeout(expiryTimer);
    expiryTimer = null;
  }

  function revoke(value = confirmation) {
    if (!value?.token || !task || !getSessionId?.()) return;
    // Confirmation bearer tokens are sent only in this authenticated POST body.
    void api(task.recoveryFlow ? '/api/crm/recovery/confirmations/revoke' : '/api/crm/confirmations/revoke', {
      method: 'POST',
      body: JSON.stringify(task.recoveryFlow
        ? { capability: recovery?.capability, action: value.action, requestKey: value.requestKey, confirmationToken: value.token }
        : { sessionId: getSessionId(), action: value.action, requestKey: value.requestKey, confirmationToken: value.token })
    }).catch(() => {});
  }

  function dismiss({ preserveRecovery = false } = {}) {
    if (busy || (!task && !confirmation)) return false;
    const previous = confirmation;
    if (!preserveRecovery && previous) revoke(previous);
    clearExpiry();
    confirmation = null;
    if (!preserveRecovery) {
      task = null;
      appointments = [];
      availability = null;
      completedAppointment = null;
      recovery = null;
      try { sessionStorage.removeItem(storageKey); } catch {}
    } else {
      saveTask();
    }
    render();
    return true;
  }

  function button(label, action, variant = 'secondary', disabled = false) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = `ainour-receptionist-button ${variant}`;
    element.dataset.receptionist = action;
    element.textContent = label;
    element.disabled = Boolean(disabled || busy);
    return element;
  }

  function field(labelText, name, value, { type = 'text', required = false, maxLength, autocomplete, hint } = {}) {
    const wrapper = document.createElement('label');
    wrapper.className = 'ainour-receptionist-field';
    const label = document.createElement('span');
    label.textContent = labelText;
    const input = document.createElement('input');
    input.type = type;
    input.name = name;
    input.value = value || '';
    input.required = required;
    if (maxLength) input.maxLength = maxLength;
    if (autocomplete) input.autocomplete = autocomplete;
    wrapper.append(label, input);
    if (hint) {
      const small = document.createElement('small');
      small.textContent = hint;
      wrapper.appendChild(small);
    }
    return wrapper;
  }

  function makeSection(title, description = '') {
    const section = document.createElement('section');
    section.className = 'ainour-receptionist-card';
    section.setAttribute('role', 'region');
    const heading = document.createElement('div');
    heading.className = 'ainour-receptionist-heading';
    const copy = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = title;
    h.id = titleId;
    h.tabIndex = -1;
    const sub = document.createElement('p');
    sub.className = 'ainour-receptionist-description';
    sub.textContent = description;
    copy.append(h, sub);
    heading.appendChild(copy);
    heading.appendChild(button(say('Dismiss', 'Fermer'), 'dismiss', 'icon', busy));
    section.setAttribute('aria-labelledby', h.id);
    section.appendChild(heading);
    if (task?.statusMessage) {
      const status = document.createElement('p');
      status.className = `ainour-receptionist-status ${task.statusKind || 'info'}`;
      status.setAttribute('role', 'status');
      status.textContent = task.statusMessage;
      section.appendChild(status);
    }
    return section;
  }

  function addDisclosure(section, text) {
    const disclosure = document.createElement('p');
    disclosure.className = 'ainour-receptionist-disclosure';
    disclosure.textContent = text;
    section.appendChild(disclosure);
  }

  function addContactProcessingNotice(section, action) {
    const notice = document.createElement('p');
    notice.className = 'ainour-receptionist-disclosure ainour-receptionist-contact-notice';
    notice.appendChild(document.createTextNode(action === 'booking'
      ? say('By sending, you authorize me to use these details to arrange this meeting. No marketing.', 'En envoyant, vous m’autorisez à utiliser ces renseignements pour organiser ce rendez-vous. Aucun marketing.')
      : say('By sending, you authorize me to use these details to handle this request. No marketing.', 'En envoyant, vous m’autorisez à utiliser ces renseignements pour traiter cette demande. Aucun marketing.')));
    const link = document.createElement('a');
    link.href = '/privacy/';
    link.textContent = say('Privacy', 'Confidentialité');
    notice.appendChild(link);
    section.appendChild(notice);
  }

  function addDetail(list, labelText, value) {
    const item = document.createElement('div');
    item.className = 'ainour-receptionist-detail';
    const label = document.createElement('dt');
    label.textContent = labelText;
    const content = document.createElement('dd');
    content.textContent = value === undefined || value === null || value === '' ? say('Not provided', 'Non fourni') : String(value);
    item.append(label, content);
    list.appendChild(item);
  }

  function addButtonRow(section, ...buttons) {
    const row = document.createElement('div');
    row.className = 'ainour-receptionist-actions';
    row.append(...buttons.filter(Boolean));
    section.appendChild(row);
  }

  function workflowTitle() {
    if (task?.workflow === 'booking') return say('Plan a meeting', 'Planifier une rencontre');
    if (task?.workflow === 'manage') return say('Your appointments', 'Vos rendez-vous');
    return contactMode
      ? say('Tell me what you’re working on', 'Dites-moi sur quoi vous travaillez')
      : say('Contact Nour', 'Contacter Nour');
  }

  function statusLabel(value) {
    const labels = fr()
      ? { confirmed: 'confirmé', cancelled: 'annulé', canceled: 'annulé', rescheduled: 'reporté', pending: 'en attente', calendar_pending: 'en attente', change_pending: 'modification en cours', reserved: 'en attente', failed: 'échoué' }
      : { confirmed: 'confirmed', cancelled: 'cancelled', canceled: 'cancelled', rescheduled: 'rescheduled', pending: 'pending', calendar_pending: 'pending', change_pending: 'change in progress', reserved: 'pending', failed: 'failed' };
    return labels[value] || say('pending', 'en attente');
  }

  function inquiryTypeLabel(value) {
    const labels = fr()
      ? { general: 'Général', consulting: 'Conseil en IA', recruitment: 'Recrutement', partnership: 'Collaboration', media: 'Médias', other: 'Autre' }
      : { general: 'General', consulting: 'AI consulting', recruitment: 'Recruitment', partnership: 'Partnership', media: 'Media', other: 'Other' };
    return labels[value] || value;
  }

  function render() {
    if (!rootElement) return;
    const preserveFocus = rootElement.contains(document.activeElement);
    rootElement.replaceChildren();
    rootElement.scrollTop = 0;
    rootElement.hidden = !task;
    clearExpiry();
    if (!task) return;

    let title = workflowTitle();
    if (task.stage === 'booking-form') normalizeBookingStep();
    const bookingCopy = task.stage === 'booking-form' ? BOOKING_FIELD_COPY[task.guidedField] : null;
    let description = task.stage === 'inquiry-form'
      ? task.inquiryPrefilled
        ? say('Please review your details before sending.', 'Veuillez vérifier vos coordonnées avant l’envoi.')
        : say('Complete the form, then select Send inquiry.', 'Remplissez le formulaire, puis sélectionnez Envoyer la demande.')
      : task.stage === 'booking-form'
        ? say(
          `Step ${BOOKING_STEPS.indexOf(task.guidedField) + 1} of ${BOOKING_STEPS.length}. ${bookingCopy.en}`,
          `Étape ${BOOKING_STEPS.indexOf(task.guidedField) + 1} sur ${BOOKING_STEPS.length}. ${bookingCopy.fr}`
        )
        : say('Review the change before continuing.', 'Vérifiez la modification avant de continuer.');
    if (task.stage === 'review' || task.stage === 'resume-review') {
      title = say('Review this change', 'Vérifier la modification');
      description = say('Only the action you choose here can change your meeting.', 'Seule l’action choisie ici peut modifier votre rendez-vous.');
    }
    if (task.stage === 'outcome') {
      title = say('Your request', 'Votre demande');
      description = say('Here’s the latest update.', 'Voici la dernière mise à jour.');
    }
    const section = makeSection(title, description);
    rootElement.appendChild(section);

    if (task.stage === 'inquiry-form') {
      renderInquiryForm(section);
    }
    else if (task.stage === 'booking-form') renderBookingForm(section);
    else if (task.stage === 'preparing' || task.stage === 'loading-slots' || task.stage === 'loading-appointments' || task.stage === 'submitting') renderProgress(section);
    else if (task.stage === 'review') renderConfirmationReview(section);
    else if (task.stage === 'resume-review') renderResumeReview(section);
    else if (task.stage === 'slots') renderSlots(section);
    else if (task.stage === 'availability-unavailable') renderAvailabilityUnavailable(section);
    else if (task.stage === 'appointments') renderAppointments(section);
    else if (task.stage === 'appointment-detail') renderAppointmentDetail(section);
    else if (task.stage === 'recovery-request') renderRecoveryRequest(section);
    else if (task.stage === 'recovery-code') renderRecoveryCode(section);
    else if (task.stage === 'outcome') renderOutcome(section);
    else renderProgress(section);

    rootElement.hidden = false;
    if (preserveFocus) rootElement.querySelector(`[id="${titleId}"]`)?.focus({ preventScroll: true });
    if (task.stage === 'review' && confirmation?.expiresAt) {
      expiryTimer = setTimeout(() => {
        if (!confirmation || Date.now() < confirmation.expiresAt) return;
        confirmation = null;
        task.stage = 'resume-review';
        setStatus(say('This confirmation expired. Refresh it to continue.', 'Cette confirmation a expiré. Actualisez-la pour continuer.'), 'warning');
        saveTask();
        render();
      }, Math.max(0, confirmation.expiresAt - Date.now()) + 50);
    }
  }

  function renderProgress(section) {
    const message = document.createElement('p');
    message.className = 'ainour-receptionist-progress';
    message.textContent = task.statusMessage || say('Checking…', 'Vérification…');
    section.appendChild(message);
  }

  function renderInquiryForm(section) {
    const values = task.inquiryDetails || task.prefill || {};
    const form = document.createElement('form');
    form.className = 'ainour-receptionist-form';
    form.dataset.receptionistForm = 'inquiry';
    if (task.inquiryPrefilled) addDisclosure(form, say('Please review your details before sending.', 'Veuillez vérifier vos coordonnées avant l’envoi.'));
    form.appendChild(field(say('Full name', 'Nom complet'), 'fullName', values.fullName, {
      required: true, maxLength: 120, autocomplete: 'name',
      hint: say('Check the exact spelling, especially if you spoke it.', 'Vérifiez l’orthographe exacte, surtout si vous l’avez dictée.')
    }));
    form.appendChild(field(say('Email address', 'Adresse courriel'), 'email', values.email, {
      type: 'email', required: true, maxLength: 254, autocomplete: 'email',
      hint: say('Check every character. Speech recognition can mishear names and email addresses.', 'Vérifiez chaque caractère. La reconnaissance vocale peut mal entendre les noms et les adresses courriel.')
    }));
    form.appendChild(field(say('Company or organization (optional)', 'Entreprise ou organisme (facultatif)'), 'organization', values.organization, { maxLength: 160, autocomplete: 'organization' }));

    const categoryLabel = document.createElement('label');
    categoryLabel.className = 'ainour-receptionist-field';
    const categoryCaption = document.createElement('span');
    categoryCaption.textContent = say('Inquiry category', 'Catégorie de demande');
    const category = document.createElement('select');
    category.name = 'inquiryType';
    const names = fr()
      ? { general: 'Général', consulting: 'Conseil en IA', recruitment: 'Recrutement', partnership: 'Collaboration', media: 'Médias', other: 'Autre' }
      : { general: 'General', consulting: 'AI consulting', recruitment: 'Recruitment', partnership: 'Partnership', media: 'Media', other: 'Other' };
    for (const type of INQUIRY_TYPES) {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = names[type];
      option.selected = (values.inquiryType || 'general') === type;
      category.appendChild(option);
    }
    categoryLabel.append(categoryCaption, category);
    form.appendChild(categoryLabel);

    const summaryLabel = document.createElement('label');
    summaryLabel.className = 'ainour-receptionist-field';
    const summaryCaption = document.createElement('span');
    summaryCaption.textContent = say('Message or reason for contacting Nour', 'Message ou motif pour contacter Nour');
    const summary = document.createElement('textarea');
    summary.name = 'summary';
    summary.required = true;
    summary.maxLength = 1200;
    summary.rows = 4;
    summary.value = values.summary || '';
    summaryLabel.append(summaryCaption, summary);
    form.appendChild(summaryLabel);

    if (contactMode) addContactProcessingNotice(form, 'inquiry');
    else {
      addDisclosure(form, say(
        'Sending this inquiry lets Nour keep these details to respond and, if enabled, send related service email. It does not authorize marketing or unrelated follow-up.',
        'L’envoi permet à Nour de conserver ces renseignements pour vous répondre et, si cette fonction est activée, de vous transmettre des courriels de service liés à votre demande. Il n’autorise ni marketing ni suivi sans lien.'
      ));
      addDisclosure(form, say('Your unfinished form is not saved.', 'Votre formulaire incomplet n’est pas enregistré.'));
    }
    const actions = document.createElement('div');
    actions.className = 'ainour-receptionist-actions';
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'ainour-receptionist-button primary';
    submit.textContent = say('Send inquiry', 'Envoyer la demande');
    submit.disabled = busy;
    const dismissButton = button(say('Not now', 'Pas maintenant'), 'dismiss', 'secondary');
    actions.append(submit, dismissButton);
    form.appendChild(actions);
    section.appendChild(form);
  }

  function bookingValues() {
    return { ...(task?.prefill || {}), ...(task?.bookingDetails || {}) };
  }

  function normalizeBookingStep() {
    if (!task || task.stage !== 'booking-form') return;
    if (BOOKING_STEPS.includes(task.guidedField)) return;
    const values = bookingValues();
    task.guidedField = BOOKING_STEPS.find((name) => !String(values[name] || '').trim())
      || BOOKING_STEPS[BOOKING_STEPS.length - 1];
  }

  function bookingStepIndex() {
    const index = BOOKING_STEPS.indexOf(task?.guidedField);
    return index < 0 ? 0 : index;
  }

  function mergeBookingDetails(patch) {
    if (!task) return;
    const base = bookingValues();
    task.bookingDetails = { ...base, ...patch };
    task.prefill = { ...(task.prefill || {}), ...patch };
  }

  function renderBookingResults(section, values, currentIndex) {
    const completed = BOOKING_STEPS.slice(0, currentIndex).filter((name) => String(values[name] || '').trim());
    if (!completed.length) return;
    const list = document.createElement('dl');
    list.className = 'ainour-receptionist-details';
    for (const name of completed) {
      const row = document.createElement('div');
      row.className = 'ainour-receptionist-detail';
      const term = document.createElement('dt');
      const copy = document.createElement('dd');
      term.textContent = bookingFieldLabel(name);
      const value = document.createElement('span');
      value.textContent = String(values[name] || '').trim();
      const change = document.createElement('button');
      change.type = 'button';
      change.className = 'ainour-receptionist-change';
      change.dataset.receptionist = 'booking-edit';
      change.dataset.field = name;
      change.textContent = say('Change', 'Modifier');
      change.setAttribute('aria-label', say(`Change ${bookingFieldLabel(name).toLowerCase()}`, `Modifier ${bookingFieldLabel(name).toLowerCase()}`));
      copy.append(value, change);
      row.append(term, copy);
      list.appendChild(row);
    }
    section.appendChild(list);
  }

  function bookingFieldLabel(name) {
    if (name === 'fullName') return say('Full name', 'Nom complet');
    if (name === 'email') return say('Email address', 'Adresse courriel');
    return say('Company or organization (optional)', 'Entreprise ou organisme (facultatif)');
  }

  function renderBookingForm(section) {
    const selected = task.selectedSlot;
    if (!selected) {
      task.stage = 'slots';
      renderSlots(section);
      return;
    }
    normalizeBookingStep();
    const values = bookingValues();
    const index = bookingStepIndex();
    const fieldName = BOOKING_STEPS[index];
    const copy = BOOKING_FIELD_COPY[fieldName];

    const list = document.createElement('dl');
    list.className = 'ainour-receptionist-details';
    addDetail(list, say('Meeting time', 'Heure du rendez-vous'), `${formatReceptionistTime(selected.startUtc, locale(), selected.timezone)} (${selected.timezone})`);
    addDetail(list, say('Length', 'Durée'), `${task.availability?.durationMinutes || 20} ${say('minutes', 'minutes')}`);
    section.appendChild(list);

    const progress = document.createElement('div');
    progress.className = 'ainour-receptionist-steps';
    progress.setAttribute('role', 'group');
    progress.setAttribute('aria-label', say('Booking progress', 'Progression de la réservation'));
    const progressCopy = document.createElement('span');
    progressCopy.textContent = say(`Step ${index + 1} of ${BOOKING_STEPS.length}`, `Étape ${index + 1} sur ${BOOKING_STEPS.length}`);
    const dots = document.createElement('span');
    dots.className = 'ainour-receptionist-step-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let step = 0; step < BOOKING_STEPS.length; step += 1) {
      const dot = document.createElement('i');
      if (step < index) dot.className = 'done';
      else if (step === index) dot.className = 'current';
      dots.appendChild(dot);
    }
    progress.append(progressCopy, dots);
    section.appendChild(progress);
    renderBookingResults(section, values, index);

    const form = document.createElement('form');
    form.className = 'ainour-receptionist-form';
    form.dataset.receptionistForm = 'booking';
    form.dataset.guidedStep = fieldName;
    if (fieldName === 'fullName') {
      form.appendChild(field(bookingFieldLabel(fieldName), 'fullName', values.fullName, {
        required: true, maxLength: 120, autocomplete: 'name',
        hint: say(copy.hintEn, copy.hintFr)
      }));
    } else if (fieldName === 'email') {
      form.appendChild(field(bookingFieldLabel(fieldName), 'email', values.email, {
        type: 'email', required: true, maxLength: 254, autocomplete: 'email',
        hint: say(copy.hintEn, copy.hintFr)
      }));
    } else {
      form.appendChild(field(bookingFieldLabel(fieldName), 'organization', values.organization, {
        maxLength: 160, autocomplete: 'organization',
        hint: say(copy.hintEn, copy.hintFr)
      }));
    }
    if (contactMode) addContactProcessingNotice(form, 'booking');
    else addDisclosure(form, say(
      'Confirming saves your details with this meeting so it can be arranged and managed. If enabled, you may receive email about this meeting only. No marketing or unrelated follow-up.',
      'La confirmation enregistre vos coordonnées avec ce rendez-vous afin de l’organiser et de le gérer. Si cette fonction est activée, vous pourriez recevoir des courriels concernant ce rendez-vous seulement. Aucun marketing ni suivi sans lien.'
    ));
    const actions = document.createElement('div');
    actions.className = 'ainour-receptionist-actions';
    if (index > 0) actions.appendChild(button(say('Back', 'Retour'), 'booking-back'));
    if (fieldName === 'organization') actions.appendChild(button(say('Skip', 'Passer'), 'booking-next'));
    const last = index === BOOKING_STEPS.length - 1;
    const submit = document.createElement('button');
    submit.type = last ? 'submit' : 'button';
    submit.className = 'ainour-receptionist-button primary';
    if (last) {
      submit.textContent = say('Confirm booking', 'Confirmer le rendez-vous');
      submit.disabled = busy;
    } else {
      submit.textContent = say('Continue', 'Continuer');
      submit.dataset.receptionist = 'booking-next';
      submit.disabled = busy;
    }
    actions.append(submit, button(say('Change time', 'Changer l’heure'), 'back-to-slots'), button(say('Not now', 'Pas maintenant'), 'dismiss'));
    form.appendChild(actions);
    section.appendChild(form);
    if (focusGuidedField) {
      focusGuidedField = false;
      requestAnimationFrame(() => form.querySelector('input')?.focus({ preventScroll: true }));
    }
  }

  function renderSlots(section, { inline = false } = {}) {
    const result = availability || task.availability;
    const options = result?.slots || [];
    if (!options.length || result?.suspended) {
      task.stage = 'availability-unavailable';
      renderAvailabilityUnavailable(section);
      return;
    }
    const policy = document.createElement('p');
    policy.className = 'ainour-receptionist-policy';
    const meetingDetails = `${result.durationMinutes} ${say('minutes', 'minutes')} · ${result.timezone}`;
    policy.textContent = result.meet === true ? `${meetingDetails} · Google Meet` : meetingDetails;
    section.appendChild(policy);
    const instructions = document.createElement('p');
    instructions.className = 'ainour-receptionist-description';
    instructions.textContent = say('Choose a time that works for you.', 'Choisissez l’heure qui vous convient.');
    section.appendChild(instructions);
    const list = document.createElement('fieldset');
    list.className = 'ainour-receptionist-slot-list';
    const legend = document.createElement('legend');
    legend.textContent = say('Available times', 'Heures disponibles');
    list.appendChild(legend);
    for (const slot of options.slice(0, 8)) {
      const label = document.createElement('label');
      label.className = 'ainour-receptionist-slot';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'receptionist-slot';
      radio.value = String(slot.startUtc);
      radio.checked = Number(task.selectedSlot?.startUtc) === Number(slot.startUtc);
      const copy = document.createElement('span');
      copy.textContent = `${formatReceptionistTime(slot.startUtc, locale(), slot.timezone)} – ${new Intl.DateTimeFormat(locale() === 'fr' ? 'fr-CA' : 'en-CA', { hour: 'numeric', minute: '2-digit', timeZone: slot.timezone }).format(slot.endUtc)} (${slot.timezone})`;
      label.append(radio, copy);
      list.appendChild(label);
    }
    section.appendChild(list);
    addDisclosure(section, say('Choosing a time does not book it. We’ll check availability again when you confirm.', 'Choisir une heure ne réserve pas le rendez-vous. Nous vérifierons de nouveau les disponibilités lorsque vous confirmerez.'));
    if (!inline) addButtonRow(section,
      button(task.workflow === 'booking' ? say('Continue', 'Continuer') : say('Review this time', 'Vérifier cette heure'), 'review-slot', 'primary', !task.selectedSlot),
      task.action === 'reschedule' ? button(say('Back', 'Retour'), 'back-to-appointment') : button(say('Close', 'Fermer'), 'dismiss'));
  }

  function renderAvailabilityUnavailable(section) {
    const copy = document.createElement('p');
    copy.className = 'ainour-receptionist-status warning';
    copy.textContent = task.availabilityCheckFailed
      ? say('Availability could not be verified. No meeting was booked. Try again later.', 'Les disponibilités n’ont pas pu être vérifiées. Aucun rendez-vous n’a été pris. Réessayez plus tard.')
      : task.availabilitySuspended
        ? say('Online booking is temporarily paused. No meeting was booked.', 'La réservation en ligne est temporairement suspendue. Aucun rendez-vous n’a été pris.')
        : say('No meeting times are available right now. No meeting was booked.', 'Aucune heure de rendez-vous n’est disponible pour le moment. Aucun rendez-vous n’a été pris.');
    section.appendChild(copy);
    addButtonRow(section,
      button(say('Check again', 'Vérifier de nouveau'), 'retry-slots', 'secondary'),
      button(say('Dismiss', 'Fermer'), 'dismiss', 'secondary'));
  }

  function renderInlineAvailabilityNotice(section) {
    const notice = document.createElement('p');
    notice.className = 'ainour-receptionist-status warning';
    notice.setAttribute('role', 'status');
    notice.textContent = say(
      'No meeting times are available right now. No meeting has been booked.',
      'Aucune heure de rendez-vous n’est disponible pour le moment. Aucun rendez-vous n’a été pris.'
    );
    section.appendChild(notice);
  }

  function renderAppointments(section) {
    if (task.appointmentsLoadFailed) {
      const failed = document.createElement('p');
      failed.className = 'ainour-receptionist-status warning';
      failed.textContent = say('We couldn’t load your appointments. Nothing was changed.', 'Nous n’avons pas pu charger vos rendez-vous. Aucune modification n’a été faite.');
      section.appendChild(failed);
      addButtonRow(section,
        button(say('Try again', 'Réessayer'), 'retry-appointments', 'primary'),
        button(say('Close', 'Fermer'), 'dismiss', 'secondary'));
      return;
    }
    if (!appointments.length) {
      const empty = document.createElement('p');
      empty.className = 'ainour-receptionist-progress';
      empty.textContent = recoveryAvailable()
        ? say('No meetings are saved in this browser. If yours is missing, you can recover it using the reference in your appointment email.', 'Aucun rendez-vous n’est enregistré dans ce navigateur. Si le vôtre manque, vous pouvez le récupérer avec la référence de votre courriel de rendez-vous.')
        : say('No meetings are saved in this browser. If you need help finding one, use the Contact page.', 'Aucun rendez-vous n’est enregistré dans ce navigateur. Pour obtenir de l’aide afin d’en retrouver un, utilisez la page Contact.');
      section.appendChild(empty);
      addButtonRow(section,
        recoveryAvailable() ? button(say('Recover an appointment', 'Récupérer un rendez-vous'), 'start-recovery', 'primary') : null,
        button(say('Close', 'Fermer'), 'dismiss', 'secondary'));
      return;
    }
    const list = document.createElement('ul');
    list.className = 'ainour-receptionist-appointments';
    for (const appointment of appointments) {
      const row = document.createElement('li');
      const details = document.createElement('div');
      details.className = 'ainour-receptionist-appointment-copy';
      const date = document.createElement('strong');
      date.textContent = formatReceptionistTime(appointment.startUtc, locale(), appointment.timezone);
      const status = document.createElement('span');
      status.textContent = statusLabel(appointment.status);
      details.append(date, status);
      const review = button(say('Review', 'Vérifier'), 'select-appointment', 'secondary');
      review.dataset.appointmentId = appointment.id;
      row.append(details, review);
      list.appendChild(row);
    }
    section.appendChild(list);
    addDisclosure(section, recoveryAvailable()
      ? say('Only meetings saved in this browser are shown. If yours is missing, use its email reference to recover it.', 'Seuls les rendez-vous enregistrés dans ce navigateur sont affichés. Si le vôtre manque, utilisez la référence de son courriel pour le récupérer.')
      : say('Only meetings saved in this browser are shown. For help finding a missing meeting, use the Contact page.', 'Seuls les rendez-vous enregistrés dans ce navigateur sont affichés. Pour obtenir de l’aide afin d’en retrouver un, utilisez la page Contact.'));
    if (recoveryAvailable()) addButtonRow(section, button(say('Recover another appointment', 'Récupérer un autre rendez-vous'), 'start-recovery', 'secondary'));
  }

  function renderRecoveryRequest(section) {
    if (!recoveryAvailable()) {
      const unavailable = document.createElement('p');
      unavailable.className = 'ainour-receptionist-status warning';
      unavailable.textContent = say('Appointment recovery is currently unavailable. Use the Contact page for help.', 'La récupération des rendez-vous est actuellement indisponible. Utilisez la page Contact pour obtenir de l’aide.');
      section.appendChild(unavailable);
      addButtonRow(section, button(say('Back', 'Retour'), 'back-to-appointments'), button(say('Close', 'Fermer'), 'dismiss'));
      return;
    }
    const form = document.createElement('form');
    form.className = 'ainour-receptionist-form';
    form.dataset.receptionistForm = 'recovery-request';
    form.appendChild(field(say('Meeting reference', 'Référence du rendez-vous'), 'reference', recovery?.reference, { required: true, maxLength: 80, autocomplete: 'off', hint: say('Use the reference in your meeting email.', 'Utilisez la référence indiquée dans le courriel du rendez-vous.') }));
    form.appendChild(field(say('Original appointment email', 'Courriel d’origine du rendez-vous'), 'email', recovery?.email, { type: 'email', required: true, maxLength: 254, autocomplete: 'email' }));
    addDisclosure(form, say('The response is the same either way. If the appointment qualifies, a code may be sent only to its email address already on file.', 'La réponse est la même dans les deux cas. Si le rendez-vous est admissible, un code peut être envoyé uniquement à l’adresse déjà enregistrée.'));
    const actions = document.createElement('div');
    actions.className = 'ainour-receptionist-actions';
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'ainour-receptionist-button primary';
    submit.textContent = say('Request verification code', 'Demander un code de vérification');
    submit.disabled = busy;
    actions.append(submit, button(say('Back', 'Retour'), 'back-to-appointments', 'secondary'));
    form.appendChild(actions);
    section.appendChild(form);
  }

  function renderRecoveryCode(section) {
    if (!recoveryAvailable()) {
      const unavailable = document.createElement('p');
      unavailable.className = 'ainour-receptionist-status warning';
      unavailable.textContent = say('Appointment recovery is currently unavailable. We can’t verify a code right now.', 'La récupération des rendez-vous est actuellement indisponible. Nous ne pouvons pas vérifier de code pour le moment.');
      section.appendChild(unavailable);
      addButtonRow(section, button(say('Back', 'Retour'), 'back-to-appointments'), button(say('Close', 'Fermer'), 'dismiss'));
      return;
    }
    const form = document.createElement('form');
    form.className = 'ainour-receptionist-form';
    form.dataset.receptionistForm = 'recovery-code';
    const code = field(say('Six-digit verification code', 'Code de vérification à six chiffres'), 'code', '', { required: true, maxLength: 6, autocomplete: 'one-time-code', hint: say('The code expires after about ten minutes and is one-use.', 'Le code expire après environ dix minutes et ne peut servir qu’une fois.') });
    const input = code.querySelector('input');
    input.inputMode = 'numeric';
    input.pattern = '\\d{6}';
    form.appendChild(code);
    addDisclosure(form, say('Successful verification grants temporary access to this appointment only. It does not change the appointment or the stored email address.', 'La vérification réussie donne temporairement accès à ce rendez-vous seulement. Elle ne modifie ni le rendez-vous ni l’adresse courriel enregistrée.'));
    const actions = document.createElement('div');
    actions.className = 'ainour-receptionist-actions';
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'ainour-receptionist-button primary';
    submit.textContent = say('Verify code', 'Vérifier le code');
    submit.disabled = busy;
    actions.append(submit, button(say('Start over', 'Recommencer'), 'start-recovery', 'secondary'));
    form.appendChild(actions);
    section.appendChild(form);
  }

  function renderAppointmentDetail(section) {
    const appointment = task.appointment;
    if (!appointment) {
      addButtonRow(section, button(say('Back to appointments', 'Retour aux rendez-vous'), 'back-to-appointments'));
      return;
    }
    const list = document.createElement('dl');
    list.className = 'ainour-receptionist-details';
    addDetail(list, say('Current time', 'Heure actuelle'), `${formatReceptionistTime(appointment.startUtc, locale(), appointment.timezone)} (${appointment.timezone})`);
    addDetail(list, say('Status', 'État'), statusLabel(appointment.status));
    section.appendChild(list);
    if (appointment.meetLink && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(appointment.meetLink)) {
      const link = document.createElement('a');
      link.className = 'ainour-receptionist-link';
      link.href = appointment.meetLink;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = say('Open Google Meet', 'Ouvrir Google Meet');
      section.appendChild(link);
    }
    const canChange = appointment.status === 'confirmed' && appointment.startUtc > Date.now();
    addDisclosure(section, task.recoveryFlow
      ? say('You can manage this meeting for about fifteen minutes. Each change needs your confirmation.', 'Vous pouvez gérer ce rendez-vous pendant environ quinze minutes. Chaque modification exige votre confirmation.')
      : say('We’ll check your meeting details again before making a change.', 'Nous vérifierons de nouveau les détails du rendez-vous avant toute modification.'));
    addButtonRow(section,
      button(say('Reschedule', 'Reporter'), 'reschedule-appointment', 'primary', !canChange),
      button(say('Cancel appointment', 'Annuler le rendez-vous'), 'cancel-appointment', 'danger', !canChange),
      button(task.recoveryFlow ? say('Close temporary access', 'Fermer l’accès temporaire') : say('Back', 'Retour'), task.recoveryFlow ? 'dismiss' : 'back-to-appointments'));
  }

  function renderConfirmationReview(section) {
    const current = confirmation;
    if (!current) {
      task.stage = 'resume-review';
      renderResumeReview(section);
      return;
    }
    const details = current.details;
    const list = document.createElement('dl');
    list.className = 'ainour-receptionist-details';
    if (current.action === 'inquiry') {
      addDetail(list, say('Full name', 'Nom complet'), details.fullName);
      addDetail(list, say('Email', 'Courriel'), details.email);
      if (details.organization) addDetail(list, say('Organization', 'Organisme'), details.organization);
      addDetail(list, say('Category', 'Catégorie'), inquiryTypeLabel(details.inquiryType));
      addDetail(list, say('Message', 'Message'), details.summary);
      addDetail(list, say('Language', 'Langue'), details.locale === 'fr' ? 'Français' : 'English');
    } else if (current.action === 'booking' || current.action === 'reschedule') {
      if (current.action === 'booking') {
        addDetail(list, say('Full name', 'Nom complet'), details.fullName);
        addDetail(list, say('Email', 'Courriel'), details.email);
        if (details.organization) addDetail(list, say('Organization', 'Organisme'), details.organization);
      }
      if (task.action === 'reschedule' && task.appointment) {
        addDetail(list, say('Current appointment', 'Rendez-vous actuel'), formatReceptionistTime(task.appointment.startUtc, locale(), task.appointment.timezone));
      }
      addDetail(list, say('New meeting time', 'Nouvelle heure de rencontre'), `${formatReceptionistTime(details.startUtc, locale(), current.timezone)} (${current.timezone})`);
      addDetail(list, say('Meeting end', 'Fin de rencontre'), `${formatReceptionistTime(details.endUtc, locale(), current.timezone)} (${current.timezone})`);
      addDetail(list, say('Duration', 'Durée'), `${current.durationMinutes || 20} ${say('minutes', 'minutes')}`);
      addDetail(list, say('Meeting link', 'Lien de rencontre'), current.meet ? 'Google Meet' : say('Not included', 'Non inclus'));
    } else if (current.action === 'cancel') {
      addDetail(list, say('Meeting to cancel', 'Rendez-vous à annuler'), task.appointment ? formatReceptionistTime(task.appointment.startUtc, locale(), task.appointment.timezone) : say('Your meeting', 'Votre rendez-vous'));
      addDetail(list, say('Change', 'Modification'), say('Cancel this meeting', 'Annuler ce rendez-vous'));
    }
    section.appendChild(list);
    addDisclosure(section, current.action === 'inquiry'
      ? say('Sending allows Nour to use these details to respond and, if enabled, send related service email. No email is promised.', 'L’envoi permet à Nour d’utiliser ces renseignements pour vous répondre et, si cette fonction est activée, de transmettre des courriels de service liés. Aucun courriel n’est garanti.')
      : say('We’ll check that your meeting is still available before making this change.', 'Nous vérifierons que votre rendez-vous est toujours disponible avant d’appliquer cette modification.'));
    const remaining = current.expiresAt - Date.now();
    const expiry = document.createElement('p');
    expiry.className = 'ainour-receptionist-expiry';
    expiry.id = expiryId;
    expiry.textContent = remaining > 0
      ? say('This confirmation is valid for five minutes.', 'Cette confirmation est valide pendant cinq minutes.')
      : say('This confirmation expired. Refresh it to continue.', 'Cette confirmation a expiré. Actualisez-la pour continuer.');
    section.appendChild(expiry);
    const confirmLabel = ({ inquiry: say('Send inquiry', 'Envoyer la demande'), booking: say('Confirm booking', 'Confirmer le rendez-vous'), reschedule: say('Confirm change', 'Confirmer la modification'), cancel: say('Cancel meeting', 'Annuler le rendez-vous') })[current.action];
    addButtonRow(section,
      button(confirmLabel, 'confirm', 'primary', remaining <= 0),
      button(current.action === 'inquiry' ? say('Edit details', 'Modifier les détails') : current.action === 'cancel' ? say('Back to appointment', 'Retour au rendez-vous') : say('Edit time', 'Modifier l’heure'), 'edit-review'),
      button(say('Dismiss', 'Fermer'), 'dismiss', 'secondary'));
  }

  function renderResumeReview(section) {
    const list = document.createElement('dl');
    list.className = 'ainour-receptionist-details';
    if (task.action === 'inquiry' && task.details) {
      addDetail(list, say('Full name', 'Nom complet'), task.details.fullName);
      addDetail(list, say('Email', 'Courriel'), task.details.email);
      if (task.details.organization) addDetail(list, say('Organization', 'Organisme'), task.details.organization);
      addDetail(list, say('Category', 'Catégorie'), inquiryTypeLabel(task.details.inquiryType));
      addDetail(list, say('Message', 'Message'), task.details.summary);
    } else if (task.details?.startUtc) {
      addDetail(list, say('Meeting time', 'Heure de rencontre'), `${formatReceptionistTime(task.details.startUtc, locale(), task.availability?.timezone || task.appointment?.timezone)} (${task.availability?.timezone || task.appointment?.timezone || 'America/Toronto'})`);
      addDetail(list, say('Duration', 'Durée'), '20 minutes');
    } else if (task.appointment) {
      addDetail(list, say('Appointment', 'Rendez-vous'), formatReceptionistTime(task.appointment.startUtc, locale(), task.appointment.timezone));
      addDetail(list, say('Requested change', 'Modification demandée'), task.action === 'cancel' ? say('Cancellation', 'Annulation') : say('Reschedule', 'Report'));
    }
    section.appendChild(list);
    addDisclosure(section, say('Nothing was submitted by reopening this screen. Refresh the confirmation to continue.', 'La réouverture de cet écran n’a rien envoyé. Actualisez la confirmation pour continuer.'));
    addButtonRow(section,
      button(say('Refresh confirmation', 'Actualiser la confirmation'), 'refresh-review', 'primary'),
      button(task.action === 'inquiry' ? say('Edit details', 'Modifier les détails') : say('Change time', 'Changer l’heure'), 'edit-review'),
      button(say('Dismiss', 'Fermer'), 'dismiss'));
  }

  function outcomeAppointment() {
    const result = task.operationResult || {};
    const source = completedAppointment || task.appointment || {};
    const startUtc = Number(source.startUtc ?? task.details?.startUtc);
    const endUtc = Number(source.endUtc ?? task.details?.endUtc);
    const status = task.action === 'cancel'
      ? (['cancelled', 'canceled'].includes(source.status) ? source.status : 'cancelled')
      : source.status || 'confirmed';
    return {
      ...source,
      id: source.id || result.appointmentId,
      startUtc,
      endUtc,
      timezone: source.timezone || task.availability?.timezone || 'America/Toronto',
      status
    };
  }

  function downloadCalendarFile(appointment) {
    const content = buildAppointmentIcs(appointment, { locale: locale() });
    if (!content || typeof Blob === 'undefined' || !globalThis.URL?.createObjectURL) return false;
    const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `nupa-meeting-${appointment.id.slice(0, 8)}.ics`;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    return true;
  }

  function renderOutcome(section) {
    const result = task.operationResult;
    const state = result?.status;
    const message = document.createElement('p');
    message.className = `ainour-receptionist-status ${state === 'done' ? 'success' : state === 'failed' ? 'error' : 'warning'}`;
    if (state === 'done') {
      if (task.action === 'inquiry') {
        message.textContent = say('Your inquiry has been received. This does not mean an email was sent.', 'Votre demande a été reçue. Cela ne signifie pas qu’un courriel a été envoyé.');
      } else if (task.action === 'booking') {
        message.textContent = say('Your meeting is confirmed.', 'Votre rendez-vous est confirmé.');
      } else if (task.action === 'reschedule') {
        message.textContent = say('Your meeting time has been changed.', 'L’heure de votre rendez-vous a été modifiée.');
      } else {
        message.textContent = say('Your meeting has been cancelled.', 'Votre rendez-vous a été annulé.');
      }
    } else if (state === 'failed') {
      message.textContent = say('This change could not be completed. Check the details and try again if you still want to proceed.', 'Cette modification n’a pas pu être effectuée. Vérifiez les renseignements et réessayez si vous souhaitez toujours continuer.');
    } else {
      message.textContent = say('We’re still checking the result. Your meeting may not be confirmed yet. Check again before trying again.', 'Nous vérifions toujours le résultat. Votre rendez-vous n’est peut-être pas encore confirmé. Vérifiez de nouveau avant de réessayer.');
    }
    section.appendChild(message);
    const appointmentResult = state === 'done' && task.action !== 'inquiry' && result?.appointmentId
      ? outcomeAppointment() : null;
    if (appointmentResult) {
      const details = document.createElement('dl');
      details.className = 'ainour-receptionist-details';
      if (Number.isFinite(appointmentResult.startUtc) && appointmentResult.startUtc > 0) {
        addDetail(details, say('Meeting time', 'Heure du rendez-vous'), `${formatReceptionistTime(appointmentResult.startUtc, locale(), appointmentResult.timezone)} (${appointmentResult.timezone})`);
      }
      if (Number.isFinite(appointmentResult.startUtc) && Number.isFinite(appointmentResult.endUtc) && appointmentResult.endUtc > appointmentResult.startUtc) {
        const minutes = (appointmentResult.endUtc - appointmentResult.startUtc) / 60_000;
        addDetail(details, say('Duration', 'Durée'), `${minutes} ${say('minutes', 'minutes')}`);
      }
      addDetail(details, say('Status', 'État'), statusLabel(appointmentResult.status));
      addDetail(details, say('Reference', 'Référence'), appointmentResult.id);
      section.appendChild(details);
    }
    if (appointmentResult?.meetLink && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(appointmentResult.meetLink) && appointmentResult.status === 'confirmed') {
      const link = document.createElement('a');
      link.className = 'ainour-receptionist-link';
      link.href = appointmentResult.meetLink;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = say('Open Google Meet', 'Ouvrir Google Meet');
      section.appendChild(link);
    }
    const calendarFile = appointmentResult && ['booking', 'reschedule'].includes(task.action)
      ? buildAppointmentIcs(appointmentResult, { locale: locale() }) : null;
    if (state === 'failed' || task.operationMissing === true) {
      addButtonRow(section,
        button(say('Try again', 'Réessayer'), 'retry-operation', 'primary'),
        button(say('Dismiss', 'Fermer')));
    } else if (state !== 'done') {
      addButtonRow(section,
        button(say('Check again', 'Vérifier de nouveau'), 'check-status', 'primary'),
        button(say('Dismiss', 'Fermer'), 'dismiss'));
    } else {
      addButtonRow(section,
        calendarFile ? button(say('Download calendar file', 'Télécharger le fichier calendrier'), 'download-ics', 'primary') : null,
        button(say('Done', 'Terminé'), 'dismiss', 'secondary'));
    }
  }

  function formDetails(form) {
    const data = new FormData(form);
    return {
      fullName: String(data.get('fullName') || '').trim(),
      email: String(data.get('email') || '').trim(),
      organization: String(data.get('organization') || '').trim() || null,
      inquiryType: String(data.get('inquiryType') || 'general'),
      summary: String(data.get('summary') || '').trim(),
      locale: locale()
    };
  }

  function bookingFormDetails(form) {
    const data = new FormData(form);
    const patch = {};
    if (data.has('fullName')) patch.fullName = String(data.get('fullName') || '').trim();
    if (data.has('email')) patch.email = String(data.get('email') || '').trim();
    if (data.has('organization')) patch.organization = String(data.get('organization') || '').trim() || null;
    mergeBookingDetails({ ...patch, organization: patch.organization ?? bookingValues().organization ?? null });
    return {
      fullName: bookingValues().fullName || '',
      email: bookingValues().email || '',
      organization: bookingValues().organization || null,
      locale: locale(),
      startUtc: task.selectedSlot.startUtc,
      endUtc: task.selectedSlot.endUtc
    };
  }

  function captureDraft() {
    if (!task || task.stage !== 'inquiry-form') return;
    const form = rootElement.querySelector('form[data-receptionist-form="inquiry"]');
    if (!form) return;
    const details = formDetails(form);
    task.inquiryDetails = details;
  }

  function captureBookingInputs(form) {
    if (!task || !form) return;
    const data = new FormData(form);
    const patch = {};
    for (const name of BOOKING_STEPS) {
      if (data.has(name)) patch[name] = String(data.get(name) || '').trim();
    }
    mergeBookingDetails(patch);
  }

  function captureBookingDraft() {
    if (!task || task.stage !== 'booking-form') return;
    const form = rootElement.querySelector('form[data-receptionist-form="booking"]');
    if (form) captureBookingInputs(form);
  }

  async function submitForm(event) {
    const form = event.target.closest('form[data-receptionist-form]');
    if (!form) return;
    event.preventDefault();
    if (busy || !form.reportValidity()) return;
    if (form.dataset.receptionistForm === 'recovery-request') {
      await requestRecovery(form);
      return;
    }
    if (form.dataset.receptionistForm === 'recovery-code') {
      await verifyRecovery(form);
      return;
    }
    if (form.dataset.receptionistForm === 'booking') {
      normalizeBookingStep();
      const index = bookingStepIndex();
      if (index < BOOKING_STEPS.length - 1) {
        const input = form.querySelector('input');
        if (input && !input.reportValidity()) return;
        captureBookingInputs(form);
        task.guidedField = BOOKING_STEPS[index + 1];
        saveTask();
        focusGuidedField = true;
        render();
        return;
      }
      const details = bookingFormDetails(form);
      task.bookingDetails = details;
      task.details = details;
      task.action = 'booking';
      task.requestKey ||= idFactory();
      task.submissionStarted = true;
      saveTask();
      await prepareConfirmation('booking', details);
      if (confirmation) await confirm();
      return;
    }
    const details = formDetails(form);
    task.inquiryDetails = details;
    task.details = details;
    task.action = 'inquiry';
    task.requestKey ||= idFactory();
    task.submissionStarted = true;
    saveTask();
    await prepareConfirmation('inquiry', details);
    if (confirmation) await confirm();
  }

  async function requestRecovery(form) {
    if (!recoveryAvailable()) {
      task.stage = 'appointments';
      setStatus(say('Appointment recovery is currently unavailable.', 'La récupération des rendez-vous est actuellement indisponible.'), 'warning');
      render();
      return;
    }
    const data = new FormData(form);
    recovery = {
      reference: String(data.get('reference') || '').trim(),
      email: String(data.get('email') || '').trim().toLowerCase(),
      challengeId: null,
      capability: null
    };
    busy = true;
    task.stage = 'recovery-code';
    setStatus(say('If the request is eligible, a code may be sent only to the email already on file. The response is the same either way.', 'Si la demande est admissible, un code peut être envoyé uniquement à l’adresse déjà enregistrée. La réponse est la même dans les deux cas.'), 'info');
    render();
    try {
      const result = await api('/api/crm/recovery/request', {
        method: 'POST',
        body: JSON.stringify({ reference: recovery.reference, email: recovery.email, locale: locale() })
      });
      recovery.challengeId = result.challengeId;
    } catch {
      recovery.challengeId = null;
      task.stage = 'recovery-request';
      setStatus(say('We couldn’t confirm whether the request was processed. If an eligible code is issued, it goes only to the email already on file. Check that mailbox before trying again.', 'Nous n’avons pas pu confirmer le traitement de la demande. Si un code admissible est émis, il sera envoyé uniquement à l’adresse déjà enregistrée. Vérifiez cette boîte avant de réessayer.'), 'warning');
    } finally {
      busy = false;
      saveTask();
      render();
    }
  }

  async function verifyRecovery(form) {
    if (!recovery) return;
    const code = String(new FormData(form).get('code') || '').trim();
    busy = true;
    setStatus(say('Checking the code…', 'Vérification du code…'), 'info');
    render();
    try {
      const result = await api('/api/crm/recovery/verify', {
        method: 'POST',
        body: JSON.stringify({ reference: recovery.reference, challengeId: recovery.challengeId, code })
      });
      if (!result?.verified || typeof result.capability !== 'string' || !result.appointment) {
        setStatus(say('The code could not be verified. It may be incorrect, expired, or already used. Request a new code if needed.', 'Le code n’a pas pu être vérifié. Il peut être incorrect, expiré ou déjà utilisé. Demandez un nouveau code au besoin.'), 'warning');
        return;
      }
      recovery.capability = result.capability;
      recovery.expiresAt = Number(result.expiresAt);
      task.recoveryFlow = true;
      task.appointment = result.appointment;
      task.stage = 'appointment-detail';
      task.action = null;
      task.details = null;
      task.requestKey = idFactory();
      setStatus(say('Appointment verified. Temporary access is available for about fifteen minutes.', 'Rendez-vous vérifié. L’accès temporaire est disponible pendant environ quinze minutes.'), 'success');
    } catch {
      setStatus(say('The code could not be verified. It may be incorrect, expired, or already used. Request a new code if needed.', 'Le code n’a pas pu être vérifié. Il peut être incorrect, expiré ou déjà utilisé. Demandez un nouveau code au besoin.'), 'warning');
    } finally {
      busy = false;
      saveTask();
      render();
    }
  }

  async function prepareConfirmation(action, details) {
    if (!task || busy) return;
    confirmation = null;
    clearExpiry();
    task.action = action;
    task.details = details;
    task.requestKey ||= idFactory();
    task.stage = 'preparing';
    setStatus(say('Preparing your request…', 'Préparation de votre demande…'), 'info');
    saveTask();
    busy = true;
    render();
    try {
      const prepared = await api(task.recoveryFlow ? '/api/crm/recovery/confirmations' : '/api/crm/confirmations', {
        method: 'POST',
        body: JSON.stringify(task.recoveryFlow
          ? { capability: recovery?.capability, action, requestKey: task.requestKey, details }
          : { sessionId: getSessionId(), action, requestKey: task.requestKey, details })
      });
      if (typeof prepared.confirmationToken !== 'string' || !Number.isFinite(Number(prepared.expiresAt))) throw Object.assign(new Error('invalid confirmation'), { code: 'INVALID_CONFIRMATION' });
      // This bearer token exists only in this closure's memory. It is excluded
      // from DOM, chat state, URLs, and session/local storage.
      confirmation = {
        token: prepared.confirmationToken,
        expiresAt: Number(prepared.expiresAt),
        action,
        requestKey: task.requestKey,
        details: prepared.details,
        timezone: prepared.timezone || task.availability?.timezone || task.appointment?.timezone || 'America/Toronto',
        durationMinutes: prepared.durationMinutes || task.availability?.durationMinutes || 20,
        meet: prepared.meet === true,
        appointment: prepared.appointment || null
      };
      task.details = prepared.details;
      task.stage = 'review';
      setStatus('');
      saveTask();
    } catch (error) {
      confirmation = null;
      task.stage = action === 'inquiry' ? 'inquiry-form' : action === 'booking' ? 'booking-form' : action === 'cancel' ? 'appointment-detail' : 'slots';
      setStatus(errorMessage(error), 'error');
      saveTask();
    } finally {
      busy = false;
      render();
    }
  }

  function errorMessage(error) {
    if (error?.status === 503 || error?.code === 'UNAVAILABLE') return say(
      'This is temporarily unavailable. Nothing was sent. Please try again later.',
      'Ce service est temporairement indisponible. Rien n’a été envoyé. Veuillez réessayer plus tard.'
    );
    if (error?.code === 'NETWORK_ERROR') return say(
      'We couldn’t connect. Check again before trying again.',
      'La connexion a échoué. Vérifiez de nouveau avant de réessayer.'
    );
    if (error?.status === 404 || error?.code === 'NOT_FOUND') return say(
      'That meeting or inquiry is not available in this browser.',
      'Ce rendez-vous ou cette demande n’est pas accessible dans ce navigateur.'
    );
    if (error?.status === 409 || error?.code === 'CONFLICT') return say(
      'The meeting details changed or that time is no longer available. Review the latest details and try again.',
      'Les détails du rendez-vous ont changé ou cette heure n’est plus disponible. Vérifiez les renseignements à jour et réessayez.'
    );
    return say('We couldn’t prepare your request. Nothing was sent.', 'Nous n’avons pas pu préparer votre demande. Rien n’a été envoyé.');
  }

  async function loadAvailability() {
    if (!task || busy) return;
    const previousStart = Number(task.selectedSlot?.startUtc) || null;
    task.stage = 'loading-slots';
    setStatus(say('Checking meeting times…', 'Vérification des heures disponibles…'), 'info');
    saveTask();
    render();
    busy = true;
    try {
      const now = Date.now();
      const response = await api('/api/crm/availability', {
        method: 'POST',
        body: JSON.stringify({ fromUtc: now + AVAILABILITY_FROM_BUFFER_MS, toUtc: now + MAX_HORIZON_MS })
      });
      availability = response;
      task.availability = { timezone: response.timezone, durationMinutes: response.durationMinutes, meet: response.meet, suspended: response.suspended, slots: response.slots.slice(0, 8) };
      task.availabilityCheckFailed = false;
      task.availabilitySuspended = response.suspended === true;
      task.selectedSlot = task.availability.slots.find((slot) => Number(slot.startUtc) === previousStart) || null;
      task.stage = response.suspended || !response.slots.length ? 'availability-unavailable' : 'slots';
      setStatus('');
    } catch (error) {
      availability = null;
      task.availabilityCheckFailed = true;
      task.availabilitySuspended = false;
      task.stage = 'availability-unavailable';
      setStatus(errorMessage(error), 'warning');
    } finally {
      busy = false;
      saveTask();
      render();
    }
  }

  async function loadAppointments() {
    if (!task || busy) return;
    task.stage = 'loading-appointments';
    setStatus(say('Loading your meetings…', 'Chargement de vos rendez-vous…'), 'info');
    saveTask();
    render();
    busy = true;
    try {
      appointments = (await api('/api/crm/appointments')).appointments || [];
      task.appointmentsLoadFailed = false;
      if (task.appointment?.id) task.appointment = appointments.find((item) => item.id === task.appointment.id) || null;
      task.stage = task.appointment ? 'appointment-detail' : 'appointments';
      setStatus('');
    } catch (error) {
      appointments = [];
      task.appointmentsLoadFailed = true;
      task.stage = 'appointments';
      setStatus(errorMessage(error), 'error');
    } finally {
      busy = false;
      saveTask();
      render();
    }
  }

  function editReview() {
    if (!task) return;
    if (confirmation) revoke(confirmation);
    confirmation = null;
    clearExpiry();
    if (task.action === 'inquiry') {
      task.inquiryDetails = task.details;
      task.stage = 'inquiry-form';
    } else if (task.action === 'cancel') {
      task.stage = 'appointment-detail';
    } else {
      task.selectedSlot = null;
      task.stage = 'slots';
    }
    setStatus('');
    saveTask();
    render();
  }

  async function confirm() {
    if (!task || busy || !confirmation) return;
    if (Date.now() >= confirmation.expiresAt) {
      confirmation = null;
      task.stage = 'resume-review';
      setStatus(say('This confirmation expired. Refresh it before continuing.', 'Cette confirmation a expiré. Actualisez-la pour continuer.'), 'warning');
      saveTask();
      render();
      return;
    }
    const active = confirmation;
    confirmation = null;
    if (active.action === 'inquiry') task.submissionStarted = true;
    clearExpiry();
    task.stage = 'submitting';
    setStatus(say('Processing your request…', 'Traitement de votre demande…'), 'info');
    saveTask();
    busy = true;
    render();
    let result;
    try {
      result = await api(task.recoveryFlow ? '/api/crm/recovery/actions' : '/api/crm/actions', {
        method: 'POST',
        body: JSON.stringify(task.recoveryFlow
          ? { capability: recovery?.capability, action: active.action, requestKey: active.requestKey, details: { ...active.details, ...(active.action === 'inquiry' ? { submissionAccepted: true } : {}) }, confirmationToken: active.token }
          : { sessionId: getSessionId(), action: active.action, requestKey: active.requestKey, details: { ...active.details, ...(active.action === 'inquiry' ? { submissionAccepted: true } : {}) }, confirmationToken: active.token })
      });
    } catch (error) {
      result = await queryStatusSilently();
      if (!result && error?.status === 403) {
        task.stage = 'resume-review';
        setStatus(say('This confirmation is no longer valid. Refresh it to continue. Nothing was submitted.', 'Cette confirmation n’est plus valide. Actualisez-la pour continuer. Rien n’a été envoyé.'), 'warning');
        saveTask();
        render();
        return;
      }
      if (!result) {
        result = { status: 'unknown' };
      }
    } finally {
      busy = false;
    }
    await acceptResult(result);
  }

  async function queryStatusSilently() {
    try {
      return await api(task.recoveryFlow ? '/api/crm/recovery/actions/status' : '/api/crm/actions/status', {
        method: 'POST', body: JSON.stringify(task.recoveryFlow
          ? { capability: recovery?.capability, requestKey: task.requestKey }
          : { sessionId: getSessionId(), requestKey: task.requestKey })
      });
    } catch { return null; }
  }

  async function checkStatus() {
    if (!task || busy) return;
    busy = true;
    task.stage = 'submitting';
    setStatus(say('Checking your request…', 'Vérification de votre demande…'), 'info');
    saveTask();
    render();
    let result;
    try {
      result = await api(task.recoveryFlow ? '/api/crm/recovery/actions/status' : '/api/crm/actions/status', {
        method: 'POST', body: JSON.stringify(task.recoveryFlow
          ? { capability: recovery?.capability, requestKey: task.requestKey }
          : { sessionId: getSessionId(), requestKey: task.requestKey })
      });
    } catch (error) {
      task.stage = 'outcome';
      task.operationResult = { status: 'unknown' };
      task.operationMissing = error?.status === 404;
      setStatus(error?.status === 404
        ? say('We couldn’t find an update yet. Nothing was sent again. Refresh the confirmation only if you still want to continue.', 'Aucune mise à jour n’a encore été trouvée. Rien n’a été envoyé de nouveau. Actualisez la confirmation seulement si vous souhaitez continuer.')
        : errorMessage(error), 'warning');
      busy = false;
      saveTask();
      render();
      return;
    }
    busy = false;
    await acceptResult(result);
  }

  async function acceptResult(result) {
    if (!task) return;
    task.operationResult = result || { status: 'unknown' };
    task.stage = 'outcome';
    setStatus('');
    if (result?.status === 'done' && result.appointmentId) {
      if (task.recoveryFlow && recovery?.capability) {
        try {
          const current = await api('/api/crm/recovery/appointment', { method: 'POST', body: JSON.stringify({ capability: recovery.capability }) });
          completedAppointment = current;
          task.appointment = current;
        } catch { completedAppointment = null; }
      } else {
        try {
          const listed = (await api('/api/crm/appointments')).appointments || [];
          completedAppointment = listed.find((item) => item.id === result.appointmentId) || null;
        } catch { completedAppointment = null; }
      }
    }
    saveTask();
    render();
  }

  async function handleAction(action, buttonElement) {
    if (!task && action !== 'dismiss') return;
    if (action === 'dismiss') { dismiss(); return; }
    if (busy) return;
    if (action === 'download-ics') {
      if (task.operationResult?.status === 'done') downloadCalendarFile(outcomeAppointment());
      return;
    }
    if (action === 'start-recovery') {
      if (!recoveryAvailable()) return;
      recovery = { reference: '', email: '', challengeId: null, capability: null };
      task.recoveryFlow = false;
      task.appointment = null;
      task.action = null;
      task.details = null;
      task.stage = 'recovery-request';
      setStatus('');
      saveTask();
      render();
      return;
    }
    if (action === 'edit-review') { editReview(); return; }
    if (action === 'refresh-review') { await prepareConfirmation(task.action, task.details); return; }
    if (action === 'confirm') { await confirm(); return; }
    if (action === 'check-status') { await checkStatus(); return; }
    if (action === 'retry-operation') {
      const retry = retryReceptionistOperation(task, idFactory);
      if (!retry) return;
      if (retry.reuse) await prepareConfirmation(retry.action, retry.details);
      else if (retry.action === 'booking' || retry.action === 'reschedule') await loadAvailability();
      else if (retry.action === 'cancel') await loadAppointments();
      else await prepareConfirmation(retry.action, retry.details);
      return;
    }
    if (action === 'retry-slots') { await loadAvailability(); return; }
    if (action === 'retry-appointments') { await loadAppointments(); return; }
    if (action === 'continue-booking') { await loadAvailability(); return; }
    if (action === 'back-to-appointments') { task.appointment = null; await loadAppointments(); return; }
    if (action === 'back-to-appointment') { task.stage = 'appointment-detail'; setStatus(''); saveTask(); render(); return; }
    if (action === 'review-slot') {
      const selected = (availability?.slots || task.availability?.slots || []).find((slot) =>
        Number(slot.startUtc) === Number(task.selectedSlot?.startUtc));
      if (!selected) {
        setStatus(say('Choose a time first.', 'Choisissez d’abord une heure.'), 'warning');
        render();
        return;
      }
      if (task.workflow === 'booking') {
        task.selectedSlot = selected;
        task.bookingDetails ||= task.prefill || {};
        task.action = null;
        task.details = null;
        task.stage = 'booking-form';
        task.guidedField = null;
        setStatus('');
        saveTask();
        focusGuidedField = true;
        render();
        return;
      }
      const details = { appointmentId: task.appointment.id, revision: task.appointment.revision, startUtc: selected.startUtc, endUtc: selected.endUtc };
      await prepareConfirmation('reschedule', details);
      return;
    }
    if (action === 'booking-next') {
      const form = rootElement.querySelector('form[data-receptionist-form="booking"]');
      const input = form?.querySelector('input');
      if (!form || !input || !input.reportValidity()) return;
      captureBookingInputs(form);
      const index = bookingStepIndex();
      const next = BOOKING_STEPS[index + 1];
      if (next) {
        task.guidedField = next;
        saveTask();
        focusGuidedField = true;
        render();
      } else if (typeof form.requestSubmit === 'function') {
        form.requestSubmit();
      }
      return;
    }
    if (action === 'booking-back') {
      const form = rootElement.querySelector('form[data-receptionist-form="booking"]');
      if (form) captureBookingInputs(form);
      const index = bookingStepIndex();
      if (index > 0) {
        task.guidedField = BOOKING_STEPS[index - 1];
        saveTask();
        focusGuidedField = true;
        render();
      }
      return;
    }
    if (action === 'booking-edit') {
      const form = rootElement.querySelector('form[data-receptionist-form="booking"]');
      if (form) captureBookingInputs(form);
      const fieldName = buttonElement?.dataset.field;
      if (BOOKING_STEPS.includes(fieldName)) {
        task.guidedField = fieldName;
        saveTask();
        focusGuidedField = true;
        render();
      }
      return;
    }
    if (action === 'back-to-slots') {
      captureBookingDraft();
      task.stage = 'slots';
      task.action = null;
      task.details = null;
      setStatus('');
      saveTask();
      render();
      return;
    }
    if (action === 'select-appointment') {
      const selected = appointments.find((item) => item.id === buttonElement?.dataset.appointmentId);
      if (!selected) return;
      task.appointment = selected;
      task.stage = 'appointment-detail';
      task.action = null;
      task.details = null;
      task.requestKey = idFactory();
      setStatus('');
      saveTask();
      render();
      return;
    }
    if (action === 'reschedule-appointment') {
      if (!task.appointment || task.appointment.status !== 'confirmed' || task.appointment.startUtc <= Date.now()) return;
      task.action = 'reschedule';
      task.requestKey = idFactory();
      await loadAvailability();
      return;
    }
    if (action === 'cancel-appointment') {
      if (!task.appointment || task.appointment.status !== 'confirmed' || task.appointment.startUtc <= Date.now()) return;
      task.action = 'cancel';
      task.requestKey = idFactory();
      await prepareConfirmation('cancel', { appointmentId: task.appointment.id, revision: task.appointment.revision });
    }
  }

  function applyInquiryPrefill(prefill) {
    if (!task || !['inquiry', 'booking'].includes(task.workflow) || !prefill || typeof prefill !== 'object') return false;
    const allowed = task.workflow === 'booking'
      ? ['fullName', 'email', 'organization']
      : ['fullName', 'email', 'organization', 'summary', 'inquiryType'];
    const guidedBooking = task.workflow === 'booking' && task.stage === 'booking-form';
    const keys = guidedBooking ? allowed.filter((key) => key === task.guidedField) : allowed;
    const patch = {};
    for (const key of keys) {
      if (guidedBooking && task.bookingEdited?.[key]) continue;
      const value = prefill[key];
      if (typeof value === 'string' && value.trim()) patch[key] = value;
    }
    if (!Object.keys(patch).length) return true;
    if (task.operationResult?.status === 'done' && task.action === 'booking') return false;

    if (confirmation) revoke(confirmation);
    confirmation = null;
    clearExpiry();
    const base = task.workflow === 'booking' ? task.bookingDetails || task.prefill || {} : task.inquiryDetails || task.prefill || {};
    task.prefill = { ...base, ...patch };
    if (task.workflow === 'booking') task.bookingDetails = { ...base, ...patch };
    else task.inquiryDetails = { ...base, ...patch };
    task.inquiryPrefilled = true;
    task.statusMessage = '';
    task.statusKind = 'info';
    task.action = null;
    task.details = null;
    task.requestKey = idFactory();
    task.stage = task.workflow === 'booking' ? (task.selectedSlot ? 'booking-form' : 'slots') : 'inquiry-form';
    if (task.workflow === 'booking' && task.stage === 'booking-form' && patch[task.guidedField]) {
      const currentIndex = BOOKING_STEPS.indexOf(task.guidedField);
      const next = BOOKING_STEPS.slice(currentIndex + 1)
        .find((name) => !String((task.bookingDetails || {})[name] || '').trim());
      if (next) task.guidedField = next;
    }
    saveTask();
    render();
    return true;
  }

  function applyBookingField(field, value) {
    if (!task || task.workflow !== 'booking' || task.stage !== 'booking-form') return false;
    if (!BOOKING_STEPS.includes(field)) return false;
    // Only the field currently shown can be updated by voice, and never after
    // the visitor has typed into it. This keeps a late tool response from
    // overwriting a correction.
    if (field !== task.guidedField) return true;
    if (task.bookingEdited?.[field]) return true;
    if (typeof value !== 'string' || !value.trim()) return true;
    mergeBookingDetails({ [field]: value.trim() });
    task.bookingEdited = { ...(task.bookingEdited || {}), [field]: true };
    const index = BOOKING_STEPS.indexOf(field);
    const next = BOOKING_STEPS.slice(index + 1)
      .find((name) => !String((task.bookingDetails || {})[name] || '').trim());
    if (next) task.guidedField = next;
    saveTask();
    render();
    return true;
  }

  function open(workflow, options = {}) {
    if (busy || !VALID_WORKFLOWS.has(workflow) || !getSessionId?.()) return false;
    if (options.startRecovery && !recoveryAvailable()) return false;
    if (task && task.workflow === workflow) {
      if (options.startRecovery) {
        if (confirmation) revoke(confirmation);
        confirmation = null;
        clearExpiry();
        recovery = { reference: '', email: '', challengeId: null, capability: null };
        task.recoveryFlow = false;
        task.appointment = null;
        task.action = null;
        task.details = null;
        task.stage = 'recovery-request';
        setStatus('');
        saveTask();
        render();
        return true;
      }
      if (options.prefill && !applyInquiryPrefill(options.prefill)) return false;
      rootElement.hidden = false;
      rootElement.querySelector('button, input, select, textarea')?.focus({ preventScroll: true });
      return true;
    }
    dismiss();
    const inferred = prefillInquiryFromConversation(getMessages?.() || []);
    const merged = { ...inferred, ...(options.prefill && typeof options.prefill === 'object' ? options.prefill : {}) };
    const prefill = workflow === 'booking'
      ? Object.fromEntries(['fullName', 'email', 'organization']
        .filter((key) => merged[key] !== undefined)
        .map((key) => [key, merged[key]]))
      : merged;
    task = {
      workflow,
      stage: workflow === 'manage' ? (options.startRecovery ? 'recovery-request' : 'loading-appointments') : workflow === 'booking' ? 'loading-slots' : 'inquiry-form',
      action: null,
      requestKey: idFactory(),
      sessionId: getSessionId(),
      prefill,
      inquiryPrefilled: hasExtractedInquiryDetails(inferred) || hasExtractedInquiryDetails(options.prefill),
      inquiryDetails: null,
      bookingDetails: null,
      guidedField: null,
      bookingEdited: null,
      inquiryId: null,
      recoveryFlow: false,
      appointment: null,
      selectedSlot: null,
      details: null,
      statusMessage: '',
      statusKind: 'info'
    };
    recovery = options.startRecovery ? { reference: '', email: '', challengeId: null, capability: null } : null;
    render();
    rootElement.querySelector(`[id="${titleId}"]`)?.focus({ preventScroll: true });
    if (workflow === 'manage' && !options.startRecovery) void loadAppointments();
    else if (workflow === 'booking') void loadAvailability();
    return true;
  }

  function verifiedAvailability(value) {
    if (!value || typeof value !== 'object' || typeof value.timezone !== 'string'
      || !Number.isInteger(value.durationMinutes) || value.durationMinutes < 5 || value.durationMinutes > 120
      || !Array.isArray(value.slots) || value.slots.length > 8) return null;
    try { new Intl.DateTimeFormat('en', { timeZone: value.timezone }); } catch { return null; }
    const slots = [];
    for (const item of value.slots) {
      if (!item || !Number.isSafeInteger(item.startUtc) || !Number.isSafeInteger(item.endUtc)
        || item.endUtc <= item.startUtc || item.endUtc - item.startUtc !== value.durationMinutes * 60_000
        || (item.timezone && item.timezone !== value.timezone)) return null;
      slots.push({
        startUtc: item.startUtc,
        endUtc: item.endUtc,
        timezone: value.timezone,
        ...(typeof item.localTime === 'string' ? { localTime: item.localTime.slice(0, 40) } : {}),
        ...(typeof item.localEndTime === 'string' ? { localEndTime: item.localEndTime.slice(0, 40) } : {}),
        ...(typeof item.utcOffset === 'string' ? { utcOffset: item.utcOffset.slice(0, 16) } : {}),
        ...(typeof item.endUtcOffset === 'string' ? { endUtcOffset: item.endUtcOffset.slice(0, 16) } : {})
      });
    }
    return { timezone: value.timezone, durationMinutes: value.durationMinutes, meet: value.meet === true,
      suspended: value.suspended === true, slots };
  }

  function showAvailability(value) {
    const next = verifiedAvailability(value);
    if (!next || busy) return false;
    if (!task || (task.workflow !== 'booking' && task.action !== 'reschedule')) {
      if (!open('booking')) return false;
    }
    if (!task || (task.workflow !== 'booking' && task.action !== 'reschedule')) return false;
    if (confirmation) revoke(confirmation);
    confirmation = null;
    clearExpiry();
    const selectedStart = Number(task.selectedSlot?.startUtc) || null;
    availability = next;
    task.availability = next;
    task.availabilityCheckFailed = false;
    task.availabilitySuspended = next.suspended;
    task.selectedSlot = next.slots.find((slot) => slot.startUtc === selectedStart) || null;
    task.details = null;
    if (task.workflow === 'booking') {
      task.action = null;
      task.stage = 'slots';
    } else {
      task.stage = 'slots';
    }
    setStatus(next.suspended || !next.slots.length
      ? (next.suspended
        ? say('Online booking is temporarily paused. No meeting has been booked.', 'La réservation en ligne est temporairement suspendue. Aucun rendez-vous n’a été pris.')
        : say('No meeting times are available right now. No meeting has been booked.', 'Aucune heure de rendez-vous n’est disponible pour le moment. Aucun rendez-vous n’a été pris.'))
      : say('Choose a time that works for you. It is not booked until you confirm.', 'Choisissez l’heure qui vous convient. Le rendez-vous ne sera pris qu’après votre confirmation.'),
    next.suspended || !next.slots.length ? 'warning' : 'info');
    saveTask();
    render();
    return true;
  }

  function selectMeetingSlot(value) {
    const slot = value?.slot;
    const next = verifiedAvailability({
      timezone: slot?.timezone,
      durationMinutes: value?.durationMinutes || slot?.durationMinutes || (Number(slot?.endUtc) - Number(slot?.startUtc)) / 60_000,
      meet: value?.meet === true || slot?.meet === true,
      suspended: false,
      slots: slot ? [slot] : []
    });
    if (!next?.slots.length || busy) return false;
    if (!task || (task.workflow !== 'booking' && task.action !== 'reschedule')) {
      if (!open('booking')) return false;
    }
    if (!task || (task.workflow !== 'booking' && task.action !== 'reschedule')) return false;
    const currentSlots = availability?.slots || task.availability?.slots || [];
    let selected = currentSlots.find((item) => item.startUtc === next.slots[0].startUtc && item.endUtc === next.slots[0].endUtc);
    if (!selected) {
      if (!showAvailability(next)) return false;
      selected = task.availability.slots[0];
    }
    if (confirmation) revoke(confirmation);
    confirmation = null;
    clearExpiry();
    task.selectedSlot = selected;
    task.details = null;
    task.stage = task.workflow === 'booking' ? 'booking-form' : 'slots';
    if (task.stage === 'booking-form') task.guidedField = null;
    setStatus(task.stage === 'booking-form'
      ? say('That time is selected. It is not booked yet. Add your contact details next.', 'Cette heure est sélectionnée. Le rendez-vous n’est pas encore pris. Ajoutez vos coordonnées.')
      : say('That time is selected. It is not booked yet.', 'Cette heure est sélectionnée. Le rendez-vous n’est pas encore pris.'), 'info');
    saveTask();
    render();
    return true;
  }

  function startRecovery() {
    return open('manage', { startRecovery: true });
  }

  function restore() {
    let stored;
    try { stored = JSON.parse(sessionStorage.getItem(storageKey) || 'null'); } catch {}
    if (!stored || !VALID_WORKFLOWS.has(stored.workflow) || !VALID_STAGES.has(stored.stage)
      || stored.sessionId !== getSessionId?.()) {
      try { sessionStorage.removeItem(storageKey); } catch {}
      return;
    }
    if (stored.workflow !== 'manage' && stored.submissionStarted !== true) {
      // Remove unsubmitted drafts saved by an older UI version.
      try { sessionStorage.removeItem(storageKey); } catch {}
      return;
    }
    if (stored.action && !VALID_ACTIONS.has(stored.action)) return;
    task = tokenFreeReceptionistTask(stored);
    confirmation = null;
    if (task.stage === 'review' || task.stage === 'preparing') task.stage = 'resume-review';
    if (task.stage === 'submitting') {
      task.stage = 'outcome';
      task.operationResult = { status: 'unknown' };
      task.statusMessage = say('This page refreshed while your request was in progress. Check again; it was not sent a second time.', 'La page s’est actualisée pendant le traitement de votre demande. Vérifiez de nouveau; elle n’a pas été envoyée une deuxième fois.');
      task.statusKind = 'warning';
    }
    render();
    if (task.stage === 'appointments' || task.stage === 'appointment-detail') void loadAppointments();
    else if (task.stage === 'slots' || task.stage === 'loading-slots') void loadAvailability();
    else if (task.stage === 'loading-appointments') void loadAppointments();
  }

  function refresh() {
    if (task) render();
  }

  rootElement?.addEventListener('submit', (event) => { void submitForm(event); });
  rootElement?.addEventListener('input', (event) => {
    if (event.target.form?.dataset.receptionistForm === 'inquiry') captureDraft();
    if (event.target.form?.dataset.receptionistForm === 'booking') {
      const field = event.target.name;
      if (BOOKING_STEPS.includes(field)) {
        task.bookingEdited = { ...(task.bookingEdited || {}), [field]: true };
      }
      captureBookingDraft();
    }
  });
  rootElement?.addEventListener('change', (event) => {
    if (event.target.matches('input[name="receptionist-slot"]')) {
      const startUtc = Number(event.target.value);
      task.selectedSlot = (availability?.slots || task.availability?.slots || []).find((slot) => Number(slot.startUtc) === startUtc) || null;
      saveTask();
      const reviewButton = rootElement.querySelector('[data-receptionist="review-slot"]');
      if (reviewButton) reviewButton.disabled = busy || !task.selectedSlot;
    } else if (event.target.form?.dataset.receptionistForm === 'inquiry') captureDraft();
    else if (event.target.form?.dataset.receptionistForm === 'booking') captureBookingDraft();
  });
  rootElement?.addEventListener('click', (event) => {
    const control = event.target.closest('[data-receptionist]');
    if (control) void handleAction(control.dataset.receptionist, control);
  });
  rootElement?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && task && !busy) {
      event.preventDefault();
      dismiss();
    }
  });

  return { open, dismiss, restore, refresh, handleAction, applyBookingField, showAvailability, selectMeetingSlot, startRecovery, isBusy: () => busy };
}
