import {
  formatReceptionistTime,
  prefillInquiryFromConversation,
  retryReceptionistOperation,
  tokenFreeReceptionistTask
} from './receptionist-ux.js';

const TASK_STORE = 'ainour:receptionist-task';
const MAX_HORIZON_MS = 14 * 86_400_000;
const VALID_WORKFLOWS = new Set(['inquiry', 'booking', 'manage']);
const VALID_ACTIONS = new Set(['inquiry', 'booking', 'reschedule', 'cancel']);
const VALID_STAGES = new Set([
  'inquiry-form', 'preparing', 'review', 'resume-review', 'loading-slots', 'slots',
  'availability-unavailable', 'loading-appointments', 'appointments', 'appointment-detail', 'recovery-request', 'recovery-code',
  'submitting', 'outcome'
]);
const INQUIRY_TYPES = ['general', 'consulting', 'recruitment', 'partnership', 'media', 'other'];

export function createReceptionistController({ root, api, getSessionId, getLocale, getMessages, idFactory }) {
  let task = null;
  let confirmation = null;
  let appointments = [];
  let availability = null;
  let completedAppointment = null;
  let recovery = null;
  let busy = false;
  let expiryTimer = null;

  const locale = () => getLocale?.() === 'fr' ? 'fr' : 'en';
  const fr = () => locale() === 'fr';
  const say = (english, french) => fr() ? french : english;
  const rootElement = root;

  function setStatus(message = '', kind = 'info') {
    if (!task) return;
    task.statusMessage = message;
    task.statusKind = kind;
  }

  function persistenceAllowed() {
    if (!task || task.recoveryFlow || task.stage === 'recovery-request' || task.stage === 'recovery-code') return false;
    if (task.workflow === 'manage' || task.inquiryId) return true;
    const scopes = task.inquiryDetails?.consent || task.details?.consent;
    return scopes?.store === true && scopes?.contact === true;
  }

  function saveTask() {
    if (!task || !persistenceAllowed()) {
      try { sessionStorage.removeItem(TASK_STORE); } catch {}
      return;
    }
    task.sessionId = getSessionId?.() || task.sessionId || '';
    try { sessionStorage.setItem(TASK_STORE, JSON.stringify(tokenFreeReceptionistTask(task))); } catch {}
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
      try { sessionStorage.removeItem(TASK_STORE); } catch {}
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
    const kicker = document.createElement('p');
    kicker.className = 'ainour-receptionist-kicker';
    kicker.textContent = say('Nupa · Visitor confirmation', 'Nupa · Confirmation visiteur');
    const h = document.createElement('h3');
    h.textContent = title;
    h.id = 'ainourReceptionistTitle';
    h.tabIndex = -1;
    const sub = document.createElement('p');
    sub.className = 'ainour-receptionist-description';
    sub.textContent = description;
    copy.append(kicker, h, sub);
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
    return say('Contact Nour', 'Contacter Nour');
  }

  function statusLabel(value) {
    const labels = fr()
      ? { confirmed: 'confirmé', cancelled: 'annulé', canceled: 'annulé', rescheduled: 'reporté', pending: 'en attente', calendar_pending: 'Calendar en attente', change_pending: 'modification en attente', reserved: 'réservé', failed: 'échoué' }
      : { confirmed: 'confirmed', cancelled: 'cancelled', canceled: 'cancelled', rescheduled: 'rescheduled', pending: 'pending', calendar_pending: 'Calendar pending', change_pending: 'change pending', reserved: 'reserved', failed: 'failed' };
    return labels[value] || String(value || '').replaceAll('_', ' ');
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
    let description = say(
      'Review the information here. Nothing is submitted unless you choose the confirmation button below.',
      'Vérifiez les renseignements ici. Rien ne sera soumis sans votre confirmation explicite ci-dessous.'
    );
    if (task.stage === 'review' || task.stage === 'resume-review') {
      title = say('Review before confirming', 'Vérifier avant de confirmer');
      description = say('This first-party review is separate from the conversation. A reply such as “yes” cannot submit it.', 'Cette vérification est distincte de la conversation. Un « oui » dans le clavardage ne peut pas la soumettre.');
    }
    if (task.stage === 'outcome') {
      title = say('Request status', 'État de la demande');
      description = say('The status shown here comes from the receptionist service.', 'L’état affiché provient du service de réception.');
    }
    const section = makeSection(title, description);
    rootElement.appendChild(section);

    if (task.stage === 'inquiry-form') {
      renderInquiryForm(section);
      if (task.workflow === 'booking' && task.availability) {
        if (!task.availability.suspended && task.availability.slots?.length) renderSlots(section, { inline: true });
        else renderInlineAvailabilityNotice(section);
      }
    }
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
    if (preserveFocus) rootElement.querySelector('#ainourReceptionistTitle')?.focus({ preventScroll: true });
    if (task.stage === 'review' && confirmation?.expiresAt) {
      expiryTimer = setTimeout(() => {
        if (!confirmation || Date.now() < confirmation.expiresAt) return;
        confirmation = null;
        task.stage = 'resume-review';
        setStatus(say('This review expired. Reopen it to get a fresh server-issued confirmation.', 'Cette vérification a expiré. Rouvrez-la pour obtenir une nouvelle confirmation du serveur.'), 'warning');
        saveTask();
        render();
      }, Math.max(0, confirmation.expiresAt - Date.now()) + 50);
    }
  }

  function renderProgress(section) {
    const message = document.createElement('p');
    message.className = 'ainour-receptionist-progress';
    message.textContent = task.statusMessage || say('Checking with the receptionist service…', 'Vérification auprès du service de réception…');
    section.appendChild(message);
  }

  function renderInquiryForm(section) {
    const values = task.inquiryDetails || task.prefill || {};
    const form = document.createElement('form');
    form.className = 'ainour-receptionist-form';
    form.dataset.receptionistForm = 'inquiry';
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

    const consentLegend = document.createElement('p');
    consentLegend.className = 'ainour-receptionist-consent-title';
    consentLegend.textContent = say('Consent choices', 'Choix de consentement');
    form.appendChild(consentLegend);
    const choices = [
      ['store', say('Required: store this inquiry and its details so it can be handled.', 'Obligatoire : conserver cette demande et ses détails pour pouvoir y donner suite.'), true],
      ['contact', say('Required: use these details to respond to this request.', 'Obligatoire : utiliser ces renseignements pour répondre à cette demande.'), true],
      ['transactional_email', say('Optional: allow transactional email updates if delivery is available.', 'Facultatif : autoriser les courriels transactionnels si l’envoi est disponible.'), false],
      ['followup', say('Optional: allow a separate future follow-up.', 'Facultatif : autoriser un suivi ultérieur distinct.'), false]
    ];
    for (const [scope, copy, required] of choices) {
      const consentLabel = document.createElement('label');
      consentLabel.className = 'ainour-receptionist-consent';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = scope;
      checkbox.checked = values.consent?.[scope] === true;
      checkbox.required = required;
      const text = document.createElement('span');
      text.textContent = copy;
      consentLabel.append(checkbox, text);
      form.appendChild(consentLabel);
    }
    addDisclosure(form, say(
      'A token-free draft may stay in this browser tab so you can resume after refresh; dismissing it clears the draft. Storage consent above controls whether the submitted inquiry is stored for handling. This review does not itself send an email.',
      'Un brouillon sans jeton peut rester dans cet onglet pour reprendre après actualisation; le fermer efface le brouillon. Le consentement de conservation ci-dessus autorise le stockage de la demande soumise. Cette vérification n’envoie pas de courriel à elle seule.'
    ));
    const actions = document.createElement('div');
    actions.className = 'ainour-receptionist-actions';
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'ainour-receptionist-button primary';
    submit.textContent = say('Review inquiry', 'Vérifier la demande');
    submit.disabled = busy;
    const dismissButton = button(say('Not now', 'Pas maintenant'), 'dismiss', 'secondary');
    actions.append(submit, dismissButton);
    form.appendChild(actions);
    section.appendChild(form);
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
    policy.textContent = fr()
      ? `Rencontre de ${result.durationMinutes} minutes · ${result.timezone} · Google Meet`
      : `${result.durationMinutes}-minute meeting · ${result.timezone} · Google Meet`;
    section.appendChild(policy);
    const instructions = document.createElement('p');
    instructions.className = 'ainour-receptionist-description';
    instructions.textContent = say('Choose a verified time. These options respect the current schedule and booking rules.', 'Choisissez une heure vérifiée. Les options respectent l’horaire et les règles de réservation en vigueur.');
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
    addDisclosure(section, say('Availability is rechecked before booking. A selected time is not a reservation.', 'Les disponibilités sont revérifiées avant la réservation. Une heure choisie n’est pas une réservation.'));
    if (!inline) addButtonRow(section,
      button(say('Review this time', 'Vérifier cette heure'), 'review-slot', 'primary', !task.selectedSlot),
      button(say('Back', 'Retour'), task.action === 'reschedule' ? 'back-to-appointment' : 'back-to-appointments', 'secondary', false));
  }

  function renderAvailabilityUnavailable(section) {
    const copy = document.createElement('p');
    copy.className = 'ainour-receptionist-status warning';
    copy.textContent = say(
      'Scheduling is temporarily unavailable or no verified times remain. No time was guessed or reserved. You can continue the conversation or try again later.',
      'La planification est temporairement indisponible ou aucune heure vérifiée ne reste. Aucune heure n’a été inventée ni réservée. Vous pouvez poursuivre la conversation ou réessayer plus tard.'
    );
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
      'No verified times are available in that window. Your inquiry details remain here; no time was guessed or reserved.',
      'Aucune heure vérifiée n’est disponible dans cette période. Les détails de votre demande restent ici; aucune heure n’a été inventée ni réservée.'
    );
    section.appendChild(notice);
  }

  function renderAppointments(section) {
    if (!appointments.length) {
      const empty = document.createElement('p');
      empty.className = 'ainour-receptionist-progress';
      empty.textContent = say('No appointments are available under this owner credential.', 'Aucun rendez-vous n’est accessible avec ces justificatifs.');
      section.appendChild(empty);
      addButtonRow(section,
        button(say('Recover an appointment', 'Récupérer un rendez-vous'), 'start-recovery', 'primary'),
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
      status.textContent = `${statusLabel(appointment.status)} · ${say('revision', 'révision')} ${appointment.revision}`;
      details.append(date, status);
      const review = button(say('Review', 'Vérifier'), 'select-appointment', 'secondary');
      review.dataset.appointmentId = appointment.id;
      row.append(details, review);
      list.appendChild(row);
    }
    section.appendChild(list);
    addDisclosure(section, say('Only appointments available to your current browser credential are shown. If you lost access, recover one appointment with its email reference.', 'Seuls les rendez-vous accessibles avec les justificatifs de ce navigateur sont affichés. Si vous avez perdu l’accès, récupérez un rendez-vous avec sa référence courriel.'));
    addButtonRow(section, button(say('Recover another appointment', 'Récupérer un autre rendez-vous'), 'start-recovery', 'secondary'));
  }

  function renderRecoveryRequest(section) {
    const form = document.createElement('form');
    form.className = 'ainour-receptionist-form';
    form.dataset.receptionistForm = 'recovery-request';
    form.appendChild(field(say('Appointment reference', 'Référence du rendez-vous'), 'reference', recovery?.reference, { required: true, maxLength: 80, autocomplete: 'off', hint: say('Use the reference in your appointment email.', 'Utilisez la référence indiquée dans le courriel du rendez-vous.') }));
    form.appendChild(field(say('Original appointment email', 'Courriel d’origine du rendez-vous'), 'email', recovery?.email, { type: 'email', required: true, maxLength: 254, autocomplete: 'email' }));
    addDisclosure(form, say('The response is the same whether or not the appointment can be matched. Verification is sent only to the email already stored for that appointment.', 'La réponse est la même, que le rendez-vous puisse être trouvé ou non. Le code est envoyé uniquement à l’adresse déjà enregistrée pour ce rendez-vous.'));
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
    addDetail(list, say('Revision', 'Révision'), appointment.revision);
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
      ? say('Temporary access is scoped to this appointment. Each change still requires a new explicit review and the current appointment revision.', 'L’accès temporaire est limité à ce rendez-vous. Chaque modification exige toujours une nouvelle vérification explicite et la révision actuelle.')
      : say('A separate confirmation is required for each change. The appointment revision will be checked again by the server.', 'Une confirmation distincte est requise pour chaque modification. Le serveur revérifiera la révision du rendez-vous.'));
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
      addDetail(list, say('Storage consent', 'Consentement de conservation'), details.consent.store ? say('Yes', 'Oui') : say('No', 'Non'));
      addDetail(list, say('Contact consent', 'Consentement de contact'), details.consent.contact ? say('Yes', 'Oui') : say('No', 'Non'));
      addDetail(list, say('Transactional email consent', 'Consentement aux courriels transactionnels'), details.consent.transactional_email ? say('Yes', 'Oui') : say('No', 'Non'));
      addDetail(list, say('Optional follow-up consent', 'Consentement facultatif au suivi'), details.consent.followup ? say('Yes', 'Oui') : say('No', 'Non'));
    } else if (current.action === 'booking' || current.action === 'reschedule') {
      if (task.inquiryDetails?.fullName) addDetail(list, say('Contact', 'Contact'), task.inquiryDetails.fullName);
      if (task.inquiryDetails?.email) addDetail(list, say('Email', 'Courriel'), task.inquiryDetails.email);
      if (current.action === 'booking' && details.inquiryId) addDetail(list, say('Linked inquiry', 'Demande liée'), details.inquiryId);
      if (task.action === 'reschedule' && task.appointment) {
        addDetail(list, say('Current appointment', 'Rendez-vous actuel'), formatReceptionistTime(task.appointment.startUtc, locale(), task.appointment.timezone));
        addDetail(list, say('Revision to change', 'Révision à modifier'), task.appointment.revision);
      }
      addDetail(list, say('New meeting time', 'Nouvelle heure de rencontre'), `${formatReceptionistTime(details.startUtc, locale(), current.timezone)} (${current.timezone})`);
      addDetail(list, say('Meeting end', 'Fin de rencontre'), `${formatReceptionistTime(details.endUtc, locale(), current.timezone)} (${current.timezone})`);
      addDetail(list, say('Duration', 'Durée'), `${current.durationMinutes || 20} ${say('minutes', 'minutes')}`);
      addDetail(list, say('Meeting link', 'Lien de rencontre'), current.meet ? 'Google Meet' : say('Not included', 'Non inclus'));
    } else if (current.action === 'cancel') {
      addDetail(list, say('Appointment to cancel', 'Rendez-vous à annuler'), task.appointment ? formatReceptionistTime(task.appointment.startUtc, locale(), task.appointment.timezone) : details.appointmentId);
      addDetail(list, say('Revision to cancel', 'Révision à annuler'), details.revision);
      addDetail(list, say('Change', 'Modification'), say('Cancellation', 'Annulation'));
    }
    section.appendChild(list);
    addDisclosure(section, current.action === 'inquiry'
      ? say('This submits the inquiry details and consent choices shown above. It does not mean an email has been sent.', 'Cela soumet la demande et les choix de consentement affichés. Cela ne signifie pas qu’un courriel a été envoyé.')
      : say('Only the change shown above is submitted. The server verifies ownership, revision, expiry and availability again.', 'Seule la modification affichée ci-dessus est soumise. Le serveur revérifie les droits, la révision, l’expiration et les disponibilités.'));
    const remaining = current.expiresAt - Date.now();
    const expiry = document.createElement('p');
    expiry.className = 'ainour-receptionist-expiry';
    expiry.id = 'ainourReceptionistExpiry';
    expiry.textContent = remaining > 0
      ? say('Confirmation expires in about two minutes.', 'La confirmation expire dans environ deux minutes.')
      : say('Confirmation expired. Reopen the review before submitting.', 'La confirmation a expiré. Rouvrez la vérification avant de soumettre.');
    section.appendChild(expiry);
    const confirmLabel = ({ inquiry: say('Confirm and submit inquiry', 'Confirmer et soumettre la demande'), booking: say('Confirm meeting', 'Confirmer la rencontre'), reschedule: say('Confirm reschedule', 'Confirmer le report'), cancel: say('Confirm cancellation', 'Confirmer l’annulation') })[current.action];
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
      addDetail(list, say('Category', 'Catégorie'), task.details.inquiryType);
      addDetail(list, say('Message', 'Message'), task.details.summary);
    } else if (task.details?.startUtc) {
      addDetail(list, say('Meeting time', 'Heure de rencontre'), `${formatReceptionistTime(task.details.startUtc, locale(), task.availability?.timezone || task.appointment?.timezone)} (${task.availability?.timezone || task.appointment?.timezone || 'America/Toronto'})`);
      addDetail(list, say('Duration', 'Durée'), '20 minutes');
    } else if (task.appointment) {
      addDetail(list, say('Appointment', 'Rendez-vous'), formatReceptionistTime(task.appointment.startUtc, locale(), task.appointment.timezone));
      addDetail(list, say('Requested change', 'Modification demandée'), task.action === 'cancel' ? say('Cancellation', 'Annulation') : say('Reschedule', 'Report'));
    }
    section.appendChild(list);
    addDisclosure(section, say('The confirmation token is not saved. Reopen the server review to get a fresh, short-lived confirmation; nothing is submitted by reopening it.', 'Le jeton de confirmation n’est pas enregistré. Rouvrez la vérification du serveur pour obtenir une nouvelle confirmation à courte durée; cette action ne soumet rien.'));
    addButtonRow(section,
      button(say('Refresh confirmation review', 'Actualiser la vérification'), 'refresh-review', 'primary'),
      button(task.action === 'inquiry' ? say('Edit details', 'Modifier les détails') : say('Edit or choose time', 'Modifier ou choisir une heure'), 'edit-review'),
      button(say('Dismiss', 'Fermer'), 'dismiss'));
  }

  function renderOutcome(section) {
    const result = task.operationResult;
    const state = result?.status;
    const message = document.createElement('p');
    message.className = `ainour-receptionist-status ${state === 'done' ? 'success' : state === 'failed' ? 'error' : 'warning'}`;
    if (state === 'done') {
      if (task.action === 'inquiry') {
        message.textContent = task.workflow === 'booking'
          ? say('Inquiry recorded. No email is claimed or implied. Next, choose a meeting time.', 'Demande enregistrée. Aucun courriel n’est affirmé ni sous-entendu. Choisissez maintenant une heure de rencontre.')
          : say('Inquiry recorded. This receipt does not mean an email was sent.', 'Demande enregistrée. Ce reçu ne signifie pas qu’un courriel a été envoyé.');
      } else if (task.action === 'booking') {
        message.textContent = say('Meeting confirmed. The Calendar result was verified by the service.', 'Rencontre confirmée. Le service a vérifié le résultat dans Calendar.');
      } else if (task.action === 'reschedule') {
        message.textContent = say('Reschedule confirmed.', 'Report confirmé.');
      } else {
        message.textContent = say('Cancellation confirmed.', 'Annulation confirmée.');
      }
    } else if (state === 'failed') {
      message.textContent = say('The service reports that this operation did not complete. Review the details and prepare a new confirmation if you still want to proceed.', 'Le service indique que cette opération n’a pas abouti. Vérifiez les détails et préparez une nouvelle confirmation si vous souhaitez toujours continuer.');
    } else {
      message.textContent = say('The operation is pending or its result could not be verified. Do not assume it succeeded; check its status before trying again.', 'L’opération est en attente ou son résultat n’a pas pu être vérifié. Ne supposez pas qu’elle a réussi; vérifiez son état avant de réessayer.');
    }
    section.appendChild(message);
    if (state === 'done' && task.action !== 'inquiry' && completedAppointment?.meetLink && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(completedAppointment.meetLink) && completedAppointment.status === 'confirmed') {
      const link = document.createElement('a');
      link.className = 'ainour-receptionist-link';
      link.href = completedAppointment.meetLink;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = say('Open Google Meet', 'Ouvrir Google Meet');
      section.appendChild(link);
    }
    if (result?.inquiryId || result?.appointmentId) {
      const reference = document.createElement('p');
      reference.className = 'ainour-receptionist-expiry';
      reference.textContent = `${say('Reference', 'Référence')}: ${result.inquiryId || result.appointmentId}`;
      section.appendChild(reference);
    }
    if (state === 'failed' || task.operationMissing === true) {
      addButtonRow(section,
        button(say('Prepare a fresh review', 'Préparer une nouvelle vérification'), 'retry-operation', 'primary'),
        button(say('Dismiss', 'Fermer')));
    } else if (state !== 'done') {
      addButtonRow(section,
        button(say('Check status', 'Vérifier l’état'), 'check-status', 'primary'),
        button(say('Dismiss', 'Fermer'), 'dismiss'));
    } else if (task.action === 'inquiry' && task.workflow === 'booking' && state === 'done') {
      addButtonRow(section, button(say('Choose a meeting time', 'Choisir une heure'), 'continue-booking', 'primary'));
    } else {
      addButtonRow(section, button(say('Done', 'Terminé'), 'dismiss', 'secondary'));
    }
  }

  function formDetails(form) {
    const data = new FormData(form);
    const consent = Object.fromEntries(['store', 'contact', 'transactional_email', 'followup'].map((scope) => [scope, data.get(scope) === 'on']));
    return {
      fullName: String(data.get('fullName') || '').trim(),
      email: String(data.get('email') || '').trim(),
      organization: String(data.get('organization') || '').trim() || null,
      inquiryType: String(data.get('inquiryType') || 'general'),
      summary: String(data.get('summary') || '').trim(),
      locale: locale(),
      consent
    };
  }

  function captureDraft() {
    if (!task || task.stage !== 'inquiry-form') return;
    const form = rootElement.querySelector('form[data-receptionist-form="inquiry"]');
    if (!form) return;
    const details = formDetails(form);
    task.inquiryDetails = details;
    if (details.consent.store && details.consent.contact) saveTask();
    else {
      try { sessionStorage.removeItem(TASK_STORE); } catch {}
    }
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
    const details = formDetails(form);
    task.inquiryDetails = details;
    task.details = details;
    task.action = 'inquiry';
    task.requestKey ||= idFactory();
    saveTask();
    await prepareConfirmation('inquiry', details);
  }

  async function requestRecovery(form) {
    const data = new FormData(form);
    recovery = {
      reference: String(data.get('reference') || '').trim(),
      email: String(data.get('email') || '').trim().toLowerCase(),
      challengeId: null,
      capability: null
    };
    busy = true;
    task.stage = 'recovery-code';
    setStatus(say('If the appointment can be matched, a code will be sent to its stored email address.', 'Si le rendez-vous peut être trouvé, un code sera envoyé à l’adresse courriel enregistrée.'), 'info');
    render();
    try {
      const result = await api('/api/crm/recovery/request', {
        method: 'POST',
        body: JSON.stringify({ reference: recovery.reference, email: recovery.email, locale: locale() })
      });
      recovery.challengeId = result.challengeId;
    } catch {
      // Keep the same next step and copy for matches and non-matches.
      recovery.challengeId = null;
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
    setStatus(say('Preparing an exact review. Nothing is being submitted.', 'Préparation d’une vérification exacte. Rien n’est soumis.'), 'info');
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
      task.stage = action === 'inquiry' ? 'inquiry-form' : action === 'cancel' ? 'appointment-detail' : 'slots';
      setStatus(errorMessage(error), 'error');
      saveTask();
    } finally {
      busy = false;
      render();
    }
  }

  function errorMessage(error) {
    if (error?.status === 503 || error?.code === 'UNAVAILABLE') return say(
      'This receptionist service is temporarily unavailable. No action was submitted. You can keep talking with Nupa or try again later.',
      'Le service de réception est temporairement indisponible. Aucune action n’a été soumise. Vous pouvez poursuivre la conversation avec Nupa ou réessayer plus tard.'
    );
    if (error?.code === 'NETWORK_ERROR') return say(
      'The network could not reach the service. No action will be replayed automatically; check status before preparing again.',
      'Le réseau n’a pas pu joindre le service. Aucune action ne sera rejouée automatiquement; vérifiez l’état avant de préparer une nouvelle confirmation.'
    );
    if (error?.status === 404 || error?.code === 'NOT_FOUND') return say(
      'That appointment or inquiry is not available under this owner credential.',
      'Ce rendez-vous ou cette demande n’est pas accessible avec ces justificatifs.'
    );
    if (error?.status === 409 || error?.code === 'CONFLICT') return say(
      'The details or appointment revision changed, or the selected time is no longer available. Review current information and try again.',
      'Les détails ou la révision du rendez-vous ont changé, ou l’heure choisie n’est plus disponible. Vérifiez les renseignements à jour et réessayez.'
    );
    return say('The service could not prepare this review. Nothing was submitted.', 'Le service n’a pas pu préparer cette vérification. Rien n’a été soumis.');
  }

  async function loadAvailability() {
    if (!task || busy) return;
    const previousStart = Number(task.selectedSlot?.startUtc) || null;
    task.stage = 'loading-slots';
    setStatus(say('Checking verified availability…', 'Vérification des disponibilités…'), 'info');
    saveTask();
    render();
    busy = true;
    try {
      const now = Date.now();
      const response = await api('/api/crm/availability', {
        method: 'POST',
        body: JSON.stringify({ fromUtc: now, toUtc: now + MAX_HORIZON_MS })
      });
      availability = response;
      task.availability = { timezone: response.timezone, durationMinutes: response.durationMinutes, meet: response.meet, suspended: response.suspended, slots: response.slots.slice(0, 8) };
      task.selectedSlot = task.availability.slots.find((slot) => Number(slot.startUtc) === previousStart) || null;
      task.stage = response.suspended || !response.slots.length ? 'availability-unavailable' : 'slots';
      setStatus('');
    } catch (error) {
      availability = null;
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
    setStatus(say('Loading appointments available to this owner credential…', 'Chargement des rendez-vous accessibles avec ces justificatifs…'), 'info');
    saveTask();
    render();
    busy = true;
    try {
      appointments = (await api('/api/crm/appointments')).appointments || [];
      if (task.appointment?.id) task.appointment = appointments.find((item) => item.id === task.appointment.id) || null;
      task.stage = task.appointment ? 'appointment-detail' : 'appointments';
      setStatus('');
    } catch (error) {
      appointments = [];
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
      setStatus(say('This review expired. Refresh it before submitting.', 'Cette vérification a expiré. Actualisez-la avant de soumettre.'), 'warning');
      saveTask();
      render();
      return;
    }
    const active = confirmation;
    confirmation = null;
    clearExpiry();
    task.stage = 'submitting';
    setStatus(say('Submitting only the action you reviewed…', 'Soumission de la seule action vérifiée…'), 'info');
    saveTask();
    busy = true;
    render();
    let result;
    try {
      result = await api(task.recoveryFlow ? '/api/crm/recovery/actions' : '/api/crm/actions', {
        method: 'POST',
        body: JSON.stringify(task.recoveryFlow
          ? { capability: recovery?.capability, action: active.action, requestKey: active.requestKey, details: active.details, confirmationToken: active.token }
          : { sessionId: getSessionId(), action: active.action, requestKey: active.requestKey, details: active.details, confirmationToken: active.token })
      });
    } catch {
      result = await queryStatusSilently();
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
    setStatus(say('Checking the saved operation status. No action is being replayed…', 'Vérification de l’état enregistré. Aucune action n’est rejouée…'), 'info');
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
        ? say('No saved operation result was found. Nothing has been replayed. Reopen the review only if you still want to proceed.', 'Aucun résultat d’opération enregistré. Rien n’a été rejoué. Rouvrez la vérification seulement si vous souhaitez toujours continuer.')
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
    if (result?.status === 'done' && task.action === 'inquiry' && task.workflow === 'booking') {
      task.inquiryId = result.inquiryId;
      task.action = null;
      task.details = null;
      task.operationResult = null;
      task.requestKey = idFactory();
      task.stage = 'loading-slots';
      setStatus(say('Your inquiry is recorded. Now checking verified meeting times…', 'Votre demande est enregistrée. Vérification des heures de rencontre…'), 'info');
      saveTask();
      await loadAvailability();
      return;
    }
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
    if (action === 'start-recovery') {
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
    if (action === 'continue-booking') { await loadAvailability(); return; }
    if (action === 'back-to-appointments') { task.appointment = null; await loadAppointments(); return; }
    if (action === 'back-to-appointment') { task.stage = 'appointment-detail'; setStatus(''); saveTask(); render(); return; }
    if (action === 'review-slot') {
      const selected = (availability?.slots || task.availability?.slots || []).find((slot) =>
        Number(slot.startUtc) === Number(task.selectedSlot?.startUtc));
      if (!selected) {
        setStatus(say('Choose one of the verified times first.', 'Choisissez d’abord une heure vérifiée.'), 'warning');
        render();
        return;
      }
      const details = task.action === 'reschedule'
        ? { appointmentId: task.appointment.id, revision: task.appointment.revision, startUtc: selected.startUtc, endUtc: selected.endUtc }
        : { inquiryId: task.inquiryId, startUtc: selected.startUtc, endUtc: selected.endUtc };
      await prepareConfirmation(task.action === 'reschedule' ? 'reschedule' : 'booking', details);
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
    const patch = {};
    for (const key of ['fullName', 'email', 'organization', 'summary', 'inquiryType']) {
      const value = prefill[key];
      if (typeof value === 'string' && value.trim()) patch[key] = value;
    }
    if (!Object.keys(patch).length) return true;
    if (task.operationResult?.status === 'done' && task.action === 'booking') return false;

    const previouslySubmitted = task.workflow === 'booking' && Boolean(task.inquiryId);
    if (confirmation) revoke(confirmation);
    confirmation = null;
    clearExpiry();
    const base = task.inquiryDetails || task.prefill || {};
    task.prefill = { ...base, ...patch };
    task.inquiryDetails = { ...base, ...patch };
    if (previouslySubmitted) {
      task.inquiryId = null;
      task.operationResult = null;
      task.statusMessage = say(
        'The earlier inquiry is unchanged. Review this corrected contact information as a new inquiry before booking.',
        'La demande précédente reste inchangée. Vérifiez ces coordonnées corrigées dans une nouvelle demande avant de réserver.'
      );
      task.statusKind = 'warning';
    } else {
      task.statusMessage = '';
      task.statusKind = 'info';
    }
    task.action = null;
    task.details = null;
    task.requestKey = idFactory();
    task.stage = 'inquiry-form';
    saveTask();
    render();
    return true;
  }

  function open(workflow, options = {}) {
    if (busy || !VALID_WORKFLOWS.has(workflow) || !getSessionId?.()) return false;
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
    const prefill = { ...inferred, ...(options.prefill && typeof options.prefill === 'object' ? options.prefill : {}) };
    task = {
      workflow,
      stage: workflow === 'manage' ? (options.startRecovery ? 'recovery-request' : 'loading-appointments') : 'inquiry-form',
      action: null,
      requestKey: idFactory(),
      sessionId: getSessionId(),
      prefill,
      inquiryDetails: null,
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
    rootElement.querySelector('#ainourReceptionistTitle')?.focus({ preventScroll: true });
    if (workflow === 'manage' && !options.startRecovery) void loadAppointments();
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
    task.selectedSlot = next.slots.find((slot) => slot.startUtc === selectedStart) || null;
    task.details = null;
    if (task.workflow === 'booking') {
      task.action = null;
      task.stage = task.inquiryId ? 'slots' : 'inquiry-form';
    } else {
      task.stage = 'slots';
    }
    setStatus(next.suspended || !next.slots.length
      ? say('No verified times were returned. No appointment is reserved.', 'Aucune heure vérifiée n’a été retournée. Aucun rendez-vous n’est réservé.')
      : say('These times were verified by the scheduling service. A selection is not a reservation.', 'Ces heures ont été vérifiées par le service de planification. Une sélection ne constitue pas une réservation.'),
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
    task.stage = task.workflow === 'booking' && !task.inquiryId ? 'inquiry-form' : 'slots';
    setStatus(say('That verified time is selected below. It is not booked or reserved.', 'Cette heure vérifiée est sélectionnée ci-dessous. Elle n’est ni réservée ni confirmée.'), 'info');
    saveTask();
    render();
    return true;
  }

  function startRecovery() {
    return open('manage', { startRecovery: true });
  }

  function restore() {
    let stored;
    try { stored = JSON.parse(sessionStorage.getItem(TASK_STORE) || 'null'); } catch {}
    if (!stored || !VALID_WORKFLOWS.has(stored.workflow) || !VALID_STAGES.has(stored.stage)
      || stored.sessionId !== getSessionId?.()) {
      try { sessionStorage.removeItem(TASK_STORE); } catch {}
      return;
    }
    if (stored.action && !VALID_ACTIONS.has(stored.action)) return;
    task = tokenFreeReceptionistTask(stored);
    confirmation = null;
    if (task.stage === 'review' || task.stage === 'preparing') task.stage = 'resume-review';
    if (task.stage === 'submitting') {
      task.stage = 'outcome';
      task.operationResult = { status: 'unknown' };
      task.statusMessage = say('This tab refreshed while a request was in progress. Check status; the action was not replayed.', 'L’onglet a été actualisé pendant une requête. Vérifiez l’état; l’action n’a pas été rejouée.');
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
    if (event.target.matches('input[type="checkbox"][name="store"],input[type="checkbox"][name="contact"]')) captureDraft();
    else if (event.target.form?.dataset.receptionistForm === 'inquiry') captureDraft();
  });
  rootElement?.addEventListener('change', (event) => {
    if (event.target.matches('input[name="receptionist-slot"]')) {
      const startUtc = Number(event.target.value);
      task.selectedSlot = (availability?.slots || task.availability?.slots || []).find((slot) => Number(slot.startUtc) === startUtc) || null;
      saveTask();
      const reviewButton = rootElement.querySelector('[data-receptionist="review-slot"]');
      if (reviewButton) reviewButton.disabled = busy || !task.selectedSlot;
    } else if (event.target.form?.dataset.receptionistForm === 'inquiry') captureDraft();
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

  return { open, dismiss, restore, refresh, handleAction, showAvailability, selectMeetingSlot, startRecovery, isBusy: () => busy };
}
