const state = {
  status: null,
  flags: null,
  limits: null,
  cost: null,
  receptionistOverview: null,
  receptionistHealth: null,
  receptionistPolicy: null,
  notificationPreferences: null,
  notificationTemplatePreviews: {},
  privacyDeletionEnabled: false,
  active: 'overview'
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const money = (micros) => `$${(Number(micros || 0) / 1_000_000).toFixed(4)}`;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const time = (value) => value ? new Date(Number(value)).toLocaleString() : '—';
const humanize = (value) => String(value || 'unavailable').replaceAll('_', ' ').replaceAll('-', ' ').replace(/\b\w/g, (char) => char.toUpperCase());

function showError(message) {
  const node = $('#error');
  node.textContent = message;
  node.classList.toggle('hidden', !message);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) }
  });
  const text = await response.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch {}
  if (response.status === 401 && body?.error === 'admin_login_required') {
    $('#session-note').textContent = 'Administrator session expired. Redirecting to sign-in…';
    setTimeout(() => { location.href = '/auth/google/start'; }, 800);
  }
  if (!response.ok) throw new Error(body?.error?.message || body?.error || `HTTP ${response.status}`);
  return body;
}

async function loadSession() {
  try {
    const session = await api('/auth/session');
    if (session.mode === 'local-token') {
      $('#session-note').textContent = 'Local token proxy · Google admin OAuth is disabled';
      $('#reauth').hidden = true;
      $('#logout').hidden = true;
      $('#revoke-all').hidden = true;
      return;
    }
    const expires = session.expiresAt ? new Date(session.expiresAt).toLocaleString() : 'unknown';
    $('#session-note').textContent = `Signed in as ${session.email} · session expires ${expires}`;
  } catch {
    $('#session-note').textContent = 'Administrator session required. Redirecting to sign-in…';
    $('#reauth').hidden = true;
    $('#logout').hidden = true;
    $('#revoke-all').hidden = true;
  }
}

async function logout() {
  await fetch('/auth/logout', { method: 'POST' });
  location.href = '/';
}

async function revokeAll() {
  if (!window.confirm('Sign out every administrator session?')) return;
  await fetch('/auth/revoke-all', { method: 'POST' });
  location.href = '/auth/google/start';
}

function cards(items) {
  return items.map((item) => `<div class="card"><div class="label">${esc(item.label)}</div><div class="value">${esc(item.value)}</div>${item.sub ? `<div class="sub">${esc(item.sub)}</div>` : ''}</div>`).join('');
}

function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map((header) => `<th>${esc(header)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function renderOverview() {
  const s = state.status;
  if (!s) return;
  const receptionist = state.receptionistOverview?.counts;
  if (receptionist) {
    const health = state.receptionistHealth?.integrations || {};
    const policy = state.receptionistPolicy;
    const operations = state.receptionistOverview.operations;
    const attention = Array.isArray(state.receptionistOverview.attention) ? state.receptionistOverview.attention : [];
    $('#receptionist-summary-cards').innerHTML = cards([
      { label: 'New inquiries', value: String(receptionist.new_inquiries), sub: 'D1 records awaiting review' },
      { label: 'Unanswered inquiries', value: String(receptionist.unanswered_inquiries), sub: 'new or follow-up required' },
      { label: 'Upcoming meetings', value: String(receptionist.upcoming_appointments), sub: 'confirmed D1 appointments' },
      { label: 'Confirmed appointments', value: String(receptionist.confirmed_appointments), sub: 'D1 records' },
      { label: 'Cancelled appointments', value: String(receptionist.cancelled_appointments), sub: 'D1 records' },
      { label: 'Rescheduled appointments', value: String(receptionist.rescheduled_appointments), sub: 'confirmed records with revisions' },
      { label: 'Pending Calendar operations', value: String(receptionist.pending_calendar_operations), sub: 'uncertain provider outcomes' },
      { label: 'Failed notifications', value: String(receptionist.failed_notifications), sub: 'failed, bounced or complained jobs' },
      { label: 'Visitor activity · 7 days', value: `${receptionist.visitors_7d} visitors`, sub: `${receptionist.sessions_7d} sessions · ${receptionist.inquiries_7d} inquiries · ${receptionist.appointments_7d} appointments` },
      { label: 'Calendar availability', value: health.calendar ? humanize(health.calendar.state) : 'Unavailable', sub: health.calendar?.availabilityCheck || 'Health state not available' },
      { label: 'Booking status', value: policy?.bookingSuspended ? 'Suspended' : 'Not suspended', sub: policy ? 'Scheduling policy' : 'Policy unavailable' },
      { label: 'D1', value: health.d1 ? humanize(health.d1.state) : 'Unavailable', sub: 'Operational data store' }
    ]);
    $('#receptionist-operations').innerHTML = operations
      ? `<h3>Operational follow-up</h3>${attention.length
        ? table(['Signal', 'Count', 'Recommended action'], attention.map((item) => [
          esc(humanize(String(item.code || '').toLowerCase())),
          esc(Number(item.count) || 0),
          esc(item.action)
        ]))
        : '<p class="muted">No aggregate operational signals currently require follow-up.</p>'}
        <p class="muted">Aggregate queue and reservation counts only; no visitor contact or message content is shown.</p>`
      : '<h3>Operational follow-up</h3><p class="muted">Operational signals are unavailable; do not infer that queues are clear.</p>';
    $('#receptionist-overview-note').textContent = `${state.receptionistOverview.source || 'Source unavailable'} · generated ${time(state.receptionistOverview.generatedAt)}. No provider totals are inferred.`;
  } else {
    $('#receptionist-summary-cards').innerHTML = cards([{ label: 'Receptionist activity', value: 'Unavailable', sub: 'D1 aggregate query did not return data' }]);
    $('#receptionist-operations').innerHTML = '<h3>Operational follow-up</h3><p class="muted">Operational signals are unavailable; do not infer that queues are clear.</p>';
  }
  $('#overview-cards').innerHTML = cards([
    { label: 'Environment', value: s.environment, sub: s.version },
    { label: 'Access', value: s.security?.publicAccess ? 'Public beta' : s.security?.betaAccessRequired ? 'Private beta' : 'Key not enforced', sub: '18+ consent required' },
    { label: 'Text model', value: s.models.text, sub: s.providers.text },
    { label: 'Live model', value: s.models.live, sub: `voice ${s.models.voice}` },
    { label: 'Daily spend (estimate)', value: money(s.budget.dailyUsdMicros), sub: `cap ${money(s.budget.dailyCapUsdMicros)}` },
    { label: 'Calendar-month spend (estimate)', value: money(s.budget.monthlyUsdMicros), sub: `cap ${money(s.budget.monthlyCapUsdMicros)}` },
    { label: 'Gemini billing', value: 'Paid Tier 1 (reported)', sub: 'API key cannot read billing metadata' },
    { label: 'Cost basis', value: 'Internal token estimate', sub: s.costs?.providerBillingApiConnected ? 'Provider billing linked' : 'Not Google invoices' },
    { label: 'Active sessions', value: String(s.counts.activeSessions ?? '—'), sub: 'unexpired anonymized sessions' },
    { label: 'Voice concurrency', value: `${s.limits?.maxConcurrentLiveSessions ?? '—'} global`, sub: `${s.limits?.maxLiveSessionsPerOwner ?? '—'} per visitor` },
    { label: 'Rate limits', value: `chat ${s.limits?.chatRateLimit ?? '—'}/${s.limits?.globalChatRateLimit ?? '—'}`, sub: `live ${s.limits?.liveRateLimit ?? '—'}/${s.limits?.globalLiveRateLimit ?? '—'} · per visitor/global per window` },
    { label: 'Knowledge corpus', value: `${s.corpus.chunks} chunks`, sub: s.corpus.contentHash },
    { label: 'Google', value: s.google.configured ? 'configured' : 'not configured', sub: `sheets ${s.google.spreadsheet ? 'yes' : 'no'} · calendar ${s.google.calendar ? 'yes' : 'no'}` },
    { label: 'Email', value: s.email?.sendEnabled ? 'send enabled' : 'dry-run', sub: `${s.email?.provider || 'not configured'} · ${s.email?.webhookConfigured ? 'webhook ready' : 'no webhook'}` },
    { label: 'Sessions', value: String(s.counts.sessions), sub: 'recent shown in Sessions' }
  ]);
  const flags = s.flags;
  $('#overview-flags').innerHTML = `<h3>Active controls</h3>${table(['Flag', 'Value'], Object.entries(flags).filter(([key]) => key !== 'persona').map(([key, value]) => [esc(key), value ? 'on' : 'off']))}`;
}

async function loadReceptionistOverview() {
  const [overview, health, preferences] = await Promise.allSettled([
    api('/api/admin/receptionist/overview'), api('/api/admin/receptionist/health'), api('/api/admin/receptionist')
  ]);
  state.receptionistOverview = overview.status === 'fulfilled' ? overview.value : null;
  state.receptionistHealth = health.status === 'fulfilled' ? health.value : null;
  state.receptionistPolicy = preferences.status === 'fulfilled' ? preferences.value.policy : null;
  if (overview.status === 'rejected') $('#receptionist-overview-note').textContent = 'D1 aggregate counts are unavailable; no statistics are estimated.';
  renderOverview();
}

const followUpOptions = [['new', 'New'], ['reviewed', 'Reviewed'], ['follow_up', 'Follow-up'], ['resolved', 'Resolved']];

async function loadInquiries() {
  const status = $('#inquiry-filter').value;
  const data = await api(`/api/admin/inquiries?status=${encodeURIComponent(status)}`);
  const items = data.inquiries || [];
  $('#inquiry-admin-list').innerHTML = items.length ? items.map((item) => {
    const consents = ['store', 'contact', 'transactional_email', 'followup'].map((scope) => `<span class="consent-chip ${item[`consent_${scope}`] ? 'granted' : ''}">${esc(scope.replaceAll('_', ' '))}: ${item[`consent_${scope}`] ? 'granted' : 'not granted'}</span>`).join('');
    const options = followUpOptions.map(([value, label]) => `<option value="${value}" ${item.follow_up_status === value ? 'selected' : ''}>${label}</option>`).join('');
    return `<article class="inquiry-card" data-inquiry-card="${esc(item.id)}">
      <div class="section-heading"><div><h3>${esc(item.inquiry_type || 'General inquiry')} · ${esc(humanize(item.follow_up_status))}</h3><p class="muted">Submitted ${esc(time(item.created_at))} · ${item.reviewed_at ? `reviewed ${esc(time(item.reviewed_at))}` : 'not yet reviewed'}</p></div><span class="status-pill">${esc(humanize(item.status))}</span></div>
      <div class="contact-line"><strong>${esc(item.full_name || 'Name not provided')}</strong><span>${esc(item.email || 'No email')}</span><span>${esc(item.phone || 'No phone')}</span>${item.organization ? `<span>${esc(item.organization)}</span>` : ''}${item.role ? `<span>${esc(item.role)}</span>` : ''}</div>
      <div class="consent-list">${consents}</div>
      <blockquote>${esc(item.summary || 'No message recorded')}</blockquote>
      <label class="notes-field">Internal notes<textarea data-inquiry-notes rows="3" maxlength="4000" placeholder="Administrator-only follow-up notes">${esc(item.internal_notes || '')}</textarea></label>
      <div class="row"><label class="filter-label">Follow-up status<select data-inquiry-status>${options}</select></label><button data-save-inquiry="${esc(item.id)}">Save inquiry</button><span class="muted">Resolved ${item.resolved_at ? esc(time(item.resolved_at)) : '—'}</span></div>
    </article>`;
  }).join('') : `<div class="empty-state">No inquiries match this filter.</div>`;
  $$('#inquiry-admin-list button[data-save-inquiry]').forEach((button) => button.addEventListener('click', async () => {
    const card = button.closest('[data-inquiry-card]');
    button.disabled = true;
    try {
      await api(`/api/admin/inquiries/${encodeURIComponent(button.dataset.saveInquiry)}`, {
        method: 'PATCH', body: JSON.stringify({ followUpStatus: card.querySelector('[data-inquiry-status]').value, internalNotes: card.querySelector('[data-inquiry-notes]').value })
      });
      await loadInquiries();
      $('#receptionist-overview-note').textContent = 'Inquiry changes saved and audited without recording contact details in the audit log.';
    } catch (error) { showError(error.message); button.disabled = false; }
  }));
}

function appointmentTime(booking) {
  const zone = booking.timezone || 'UTC';
  try {
    const formatter = new Intl.DateTimeFormat(undefined, { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' });
    return `${formatter.format(Number(booking.start_utc))} – ${formatter.format(Number(booking.end_utc))} (${zone})`;
  } catch { return `${time(booking.start_utc)} – ${time(booking.end_utc)} (${zone})`; }
}

async function loadAppointments() {
  const period = $('#appointment-period').value;
  const status = $('#appointment-filter').value;
  const data = await api(`/api/admin/appointments?period=${encodeURIComponent(period)}&status=${encodeURIComponent(status)}`);
  const items = data.appointments || [];
  $('#appointment-admin-list').innerHTML = items.length ? table(
    ['Meeting', 'Contact', 'Status', 'Calendar sync', 'Revision', 'Pending operation', 'Last updated'],
    items.map((booking) => [
      esc(appointmentTime(booking)), esc(booking.full_name || 'Contact unavailable'), esc(humanize(booking.status)),
      esc(humanize(booking.calendar_sync_state)), esc(booking.revision ?? 0), booking.operation_pending ? 'Pending reconciliation' : '—', time(booking.updated_at)
    ])
  ) : `<div class="empty-state">No appointments match these filters.</div>`;
}

async function loadReconciliation() {
  const data = await api('/api/admin/receptionist/operations');
  const operations = data.operations || [];
  $('#reconciliation-note').textContent = data.reconciliationEnabled
    ? 'Reconciliation is available only while the environment, CRM-write, and Google-write gates permit it.'
    : 'Read-only: reconciliation is disabled by the environment, CRM-write, or Google-write gate.';
  $('#reconciliation-list').innerHTML = operations.length ? table(
    ['Operation', 'Action', 'State', 'Created', 'Last checked', 'Attempts', 'Appointment window', ''],
    operations.map((item) => [
      `<code>${esc(item.operationId.slice(0, 12))}…</code>`, esc(humanize(item.action)), esc(humanize(item.status)), time(item.createdAt), time(item.lastCheckedAt), esc(item.attempts),
      item.startUtc ? `${esc(time(item.startUtc))} – ${esc(time(item.endUtc))}` : '—',
      data.reconciliationEnabled ? `<button data-reconcile-operation="${esc(item.operationId)}">Verify / reconcile</button>` : 'Read only'
    ])
  ) : `<div class="empty-state">No uncertain Calendar operations.</div>`;
  $$('[data-reconcile-operation]').forEach((button) => button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const result = await api(`/api/admin/receptionist/operations/${encodeURIComponent(button.dataset.reconcileOperation)}/reconcile`, { method: 'POST', body: '{}' });
      $('#reconciliation-note').textContent = `Reconciliation result: ${humanize(result.result.status)}${result.result.reason ? ` · ${humanize(result.result.reason)}` : ''}`;
      await loadReconciliation();
      await loadAppointments();
    } catch (error) { showError(error.message); button.disabled = false; }
  }));
}

const scheduleLabels = {
  durationMinutes: 'Meeting duration (minutes)', opens: 'Working day starts', closes: 'Working day ends', timezone: 'Scheduling time zone',
  noticeHours: 'Advance notice (hours)', bufferMinutes: 'Meeting buffer (minutes)', horizonDays: 'Booking horizon (days)', meet: 'Google Meet enabled', bookingSuspended: 'Temporarily suspend new bookings'
};

function renderScheduleLists() {
  const policy = state.receptionistPolicy;
  if (!policy) return;
  $('#unavailable-date-list').innerHTML = policy.unavailableDates.length ? policy.unavailableDates.map((date) => `<li>${esc(date)} <button type="button" class="secondary" data-remove-unavailable="${esc(date)}">Remove</button></li>`).join('') : '<li class="muted">No unavailable dates.</li>';
  $('#vacation-list').innerHTML = policy.vacationPeriods.length ? policy.vacationPeriods.map((period, index) => `<li>${esc(period.startDate)} through ${esc(period.endDate)} <button type="button" class="secondary" data-remove-vacation="${index}">Remove</button></li>`).join('') : '<li class="muted">No vacation periods.</li>';
  $('#exception-list').innerHTML = policy.scheduleExceptions.length ? policy.scheduleExceptions.map((exception, index) => `<li>${esc(exception.date)} · ${exception.closed ? 'closed' : `${esc(exception.opens)}–${esc(exception.closes)}`} <button type="button" class="secondary" data-remove-exception="${index}">Remove</button></li>`).join('') : '<li class="muted">No schedule exceptions.</li>';
  $$('[data-remove-unavailable]').forEach((button) => button.addEventListener('click', () => { policy.unavailableDates = policy.unavailableDates.filter((date) => date !== button.dataset.removeUnavailable); renderScheduleLists(); }));
  $$('[data-remove-vacation]').forEach((button) => button.addEventListener('click', () => { policy.vacationPeriods.splice(Number(button.dataset.removeVacation), 1); renderScheduleLists(); }));
  $$('[data-remove-exception]').forEach((button) => button.addEventListener('click', () => { policy.scheduleExceptions.splice(Number(button.dataset.removeException), 1); renderScheduleLists(); }));
}

function renderScheduleForm() {
  const policy = state.receptionistPolicy;
  if (!policy) return;
  const fields = Object.entries(scheduleLabels).map(([key, label]) => {
    const type = typeof policy[key] === 'boolean' ? 'checkbox' : ['opens', 'closes'].includes(key) ? 'time' : key === 'timezone' ? 'text' : 'number';
    const control = type === 'checkbox'
      ? `<input name="${key}" type="checkbox" ${policy[key] ? 'checked' : ''}>`
      : `<input name="${key}" type="${type}" value="${esc(policy[key] ?? '')}" ${type === 'number' ? `min="${key === 'durationMinutes' ? 5 : key === 'bufferMinutes' ? 0 : 1}" max="${key === 'durationMinutes' ? 120 : key === 'bufferMinutes' ? 120 : key === 'noticeHours' ? 168 : 30}"` : ''} required>`;
    return `<label class="schedule-field">${esc(label)}${control}</label>`;
  }).join('');
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, index) => `<label class="weekday-choice"><input type="checkbox" name="weekday" value="${index}" ${policy.weekdays.includes(index) ? 'checked' : ''}>${day}</label>`).join('');
  $('#schedule-fields').innerHTML = `${fields}<fieldset class="weekday-field"><legend>Available days</legend><div class="weekday-grid">${weekdays}</div></fieldset>`;
  renderScheduleLists();
}

async function loadScheduling() {
  const data = await api('/api/admin/receptionist');
  state.receptionistPolicy = data.policy;
  renderScheduleForm();
  $('#schedule-result').textContent = `Current baseline: ${data.policy.durationMinutes} minutes · ${data.policy.timezone} · ${data.policy.bookingSuspended ? 'booking suspended' : 'booking not suspended'}. Saving does not activate public booking.`;
}

async function saveScheduling(event) {
  event.preventDefault();
  const policy = { ...state.receptionistPolicy };
  for (const input of $$('#schedule-fields input[name]')) {
    if (input.name === 'weekday') continue;
    policy[input.name] = input.type === 'checkbox' ? input.checked : input.type === 'number' ? input.valueAsNumber : input.value;
  }
  policy.weekdays = $$('#schedule-fields input[name="weekday"]:checked').map((input) => Number(input.value));
  const result = await api('/api/admin/receptionist', { method: 'PATCH', body: JSON.stringify(policy) });
  state.receptionistPolicy = result.policy;
  renderScheduleForm();
  $('#schedule-result').textContent = `Saved and audited · ${result.policy.bookingSuspended ? 'new bookings suspended' : 'booking suspension off'}.`;
  await loadReceptionistOverview();
}

function renderNotifications(data) {
  state.notificationPreferences = data.preferences;
  state.notificationTemplatePreviews = data.templatePreviews || {};
  const labels = {
    inquiryImmediate: 'Immediate inquiry notifications', bookingImmediate: 'Booking notifications',
    cancellationImmediate: 'Cancellation notifications', reschedulingImmediate: 'Rescheduling notifications',
    remindersEnabled: 'Appointment reminders', activitySummaryEnabled: 'Aggregate activity summaries'
  };
  $('#notification-fields').innerHTML = Object.entries(labels).map(([key, label]) => `<label><span>${esc(label)}</span><input type="checkbox" data-notification="${key}" ${data.preferences[key] ? 'checked' : ''}></label>`).join('');
  $$('#reminder-leads option').forEach((option) => { option.selected = data.preferences.reminderLeadHours.includes(Number(option.value)); });
  $('#summary-frequency').value = data.preferences.activitySummaryFrequency;
  $('#summary-day').value = String(data.preferences.activitySummaryDay);
  $('#summary-time').value = data.preferences.activitySummaryTime;
  $('#summary-timezone').value = data.preferences.activitySummaryTimezone;
  $('#notification-delivery-note').textContent = `Provider: ${data.delivery.provider} · delivery ${data.delivery.enabled ? 'enabled by server configuration' : 'disabled by server configuration'} · private recipient ${data.delivery.internalRecipientConfigured ? 'configured' : 'not configured'} · sender ${data.delivery.senderConfigured ? 'configured' : 'not configured'}. Public callers cannot choose recipients.`;
  $('#notification-templates').innerHTML = table(['Template', 'Audience', 'Approval', 'Editable'], (data.templates || []).map((item) => [esc(humanize(item.id)), esc(item.audience), esc(item.status), item.editable ? 'Yes' : 'No (fixed)']));
  const previewSelect = $('#notification-preview-select');
  previewSelect.innerHTML = Object.keys(state.notificationTemplatePreviews).map((key) => `<option value="${esc(key)}">${esc(key.replace(':', ' · ').replaceAll('_', ' '))}</option>`).join('');
  renderNotificationPreview();
}

async function loadNotifications() {
  const [notifications, email, recovery] = await Promise.all([
    api('/api/admin/receptionist/notifications'), api('/api/admin/email'), api('/api/admin/receptionist/recovery')
  ]);
  renderNotifications(notifications);
  renderEmailStatus(email);
  const stats = recovery.statistics || {};
  $('#recovery-statistics').innerHTML = cards([
    { label: 'Challenges (24h)', value: String(stats.challenges_24h ?? 'unavailable'), sub: recovery.enabled ? (recovery.configured ? 'enabled; secret configured' : 'enabled; secret unavailable') : 'capability disabled' },
    { label: 'Consumed (24h)', value: String(stats.consumed_24h ?? 'unavailable'), sub: 'aggregate verifications' },
    { label: 'Locked (24h)', value: String(stats.locked_24h ?? 'unavailable'), sub: 'attempt limit reached' },
    { label: 'Active challenges', value: String(stats.active_challenges ?? 'unavailable'), sub: 'expire after about 10 minutes' },
    { label: 'Active capabilities', value: String(stats.active_capabilities ?? 'unavailable'), sub: 'appointment scoped; 15-minute expiry' }
  ]);
}

function renderNotificationPreview() {
  const key = $('#notification-preview-select').value;
  const preview = state.notificationTemplatePreviews[key];
  $('#notification-preview').innerHTML = preview
    ? `<strong>${esc(preview.subject)}</strong><pre>${esc(preview.text)}</pre>`
    : '<p>Preview unavailable.</p>';
}

function renderEmailStatus(data) {
  const jobs = data.jobs || [];
  $('#email-status').innerHTML = table(
    ['Created', 'Template', 'State', 'Attempts', 'Last activity', 'Safe error code', ''],
    jobs.map((job) => [
      time(job.created_at), esc(humanize(job.kind)), esc(humanize(job.status)), `${esc(job.attempts)} / ${esc(job.max_attempts)}`,
      time(job.last_event_at || job.updated_at), esc(job.error || '—'),
      ['failed', 'dead_letter'].includes(job.status) ? `<button class="secondary" data-retry-email="${esc(job.id)}">Retry known failure</button>` : ''
    ])
  );
  $$('#email-status button[data-retry-email]').forEach((button) => button.addEventListener('click', async () => {
    if (!window.confirm('Retry this notification? Only known failures can be retried; uncertain sends are excluded.')) return;
    await api(`/api/admin/email/${encodeURIComponent(button.dataset.retryEmail)}/retry`, { method: 'POST', body: '{}' });
    await loadNotifications();
  }));
}

async function saveNotifications(event) {
  event.preventDefault();
  const preferences = Object.fromEntries($$('#notification-fields input[data-notification]').map((input) => [input.dataset.notification, input.checked]));
  preferences.reminderLeadHours = $$('#reminder-leads option:checked').map((option) => Number(option.value));
  preferences.activitySummaryFrequency = $('#summary-frequency').value;
  preferences.activitySummaryDay = Number($('#summary-day').value);
  preferences.activitySummaryTime = $('#summary-time').value;
  preferences.activitySummaryTimezone = $('#summary-timezone').value.trim();
  await api('/api/admin/receptionist/notifications', { method: 'PATCH', body: JSON.stringify(preferences) });
  renderNotifications(await api('/api/admin/receptionist/notifications'));
  $('#notification-result').textContent = 'Preferences saved and audited. Email delivery remains subject to server gates.';
}

async function loadPrivacy() {
  const [data, deletionData] = await Promise.all([
    api('/api/admin/receptionist/privacy'), api('/api/admin/receptionist/privacy/deletions')
  ]);
  $('#privacy-inventory').innerHTML = cards(Object.entries(data.inventory || {}).map(([key, value]) => ({ label: humanize(key), value: String(value), sub: 'D1 records' })));
  state.privacyDeletionEnabled = Boolean(deletionData.deletionEnabled);
  const deletionEnvironmentEnabled = Boolean(deletionData.environmentEnabled);
  const approved = Boolean(data.retentionPolicy?.approved);
  const schedule = data.retentionPolicy?.schedule || data.retentionPolicy?.defaults || {};
  $('#retention-contact-days').value = schedule?.contactsAndInquiriesDays ?? '';
  $('#retention-appointment-days').value = schedule?.appointmentsAfterEndDays ?? '';
  $('#retention-consent-days').value = schedule?.consentEvidenceDays ?? '';
  $('#retention-email-days').value = schedule?.emailMetadataDays ?? '';
  $('#privacy-retention-state').innerHTML = `<h3>Retention policy</h3><p>D1 policy state: <strong>${esc(humanize(data.retentionPolicy?.state || 'unavailable'))}</strong>. ${data.retentionPolicy?.storedInD1 ? 'A schedule is stored in this D1 database.' : 'The displayed values are source defaults only; no schedule has been written to this D1 database.'}</p><p class="muted">No age-based CRM deletion job is implemented. Conversation and diagnostic-log cleanup are separate existing jobs. D1 policy approval: ${approved ? 'yes' : 'no'} · environment gate: ${deletionEnvironmentEnabled ? 'enabled' : 'disabled'} · deletion processing gate: ${state.privacyDeletionEnabled ? 'ready' : 'closed'}. Admin controls alone cannot enable processing.</p>`;
  $('#retention-policy-result').textContent = state.privacyDeletionEnabled
    ? 'D1 policy and environment gates are ready; each deletion still requires verified ownership and explicit administrator review.'
    : 'Approved target defaults are 365 / 365 / 730 / 30 days; no age-based CRM deletion is implemented and the deletion processing gate remains closed.';
  $('#retention-preview-results').innerHTML = '';
  $('#retention-preview-note').textContent = 'This will not delete records or change the configured policy.';
  renderPrivacyDeletionCases(deletionData.cases || []);
}

function renderPrivacyDeletionCases(cases) {
  const target = $('#privacy-deletion-cases');
  if (!cases.length) { target.innerHTML = '<p class="muted">No deletion requests.</p>'; return; }
  target.innerHTML = table(['Request', 'State', 'Targets', 'Action'], cases.map((item) => {
    const request = item.request || item;
    const tasks = item.tasks || [];
    const targets = tasks.map((task) => `${esc(humanize(task.target))}: ${esc(humanize(task.status))}`).join('<br>') || 'Awaiting review';
    const actions = request.status === 'requested'
      ? `<button class="secondary" data-privacy-approve="${esc(request.id)}">Review and approve</button> <button class="danger" data-privacy-reject="${esc(request.id)}">Reject</button>`
      : ['approved', 'partial', 'processing'].includes(request.status)
        ? `<button class="secondary" data-privacy-process="${esc(request.id)}" ${state.privacyDeletionEnabled ? '' : 'disabled'}>Process verified tasks</button>`
        : '';
    const manual = tasks.filter((task) => ['manual_required', 'failed'].includes(task.status)
      && ['resend_retention', 'admin_inbox', 'google_calendar', 'google_sheets'].includes(task.target))
      .map((task) => `<button class="secondary" data-privacy-outcome="${esc(request.id)}" data-privacy-task="${esc(task.id)}">Record external outcome · ${esc(humanize(task.target))}</button>`).join(' ');
    return [esc(request.id), `${esc(humanize(request.status))}<br><small>${time(request.created_at)}</small>`, targets, `${actions} ${manual}`];
  }));
}

async function saveRetentionProposal(event) {
  event.preventDefault();
  const schedule = {
    contactsAndInquiriesDays: Number($('#retention-contact-days').value),
    appointmentsAfterEndDays: Number($('#retention-appointment-days').value),
    consentEvidenceDays: Number($('#retention-consent-days').value),
    emailMetadataDays: Number($('#retention-email-days').value)
  };
  await api('/api/admin/receptionist/privacy/retention-policy', { method: 'PATCH', body: JSON.stringify(schedule) });
  $('#retention-policy-result').textContent = 'Proposal saved and audited. No data was deleted.';
  await loadPrivacy();
}

async function approveRetentionProposal() {
  if (!window.confirm('Approve these retention periods? This does not start deletion; separate server-side settings remain required.')) return;
  await api('/api/admin/receptionist/privacy/retention-policy/approve', { method: 'POST', body: JSON.stringify({ confirmation: 'APPROVE_RETENTION_POLICY' }) });
  await loadPrivacy();
}

async function handlePrivacyDeletionAction(event) {
  const button = event.target.closest('button[data-privacy-approve],button[data-privacy-reject],button[data-privacy-process],button[data-privacy-outcome]');
  if (!button) return;
  if (button.dataset.privacyApprove) {
    if (!window.confirm('Approve this verified visitor request for deletion? This action does not bypass the disabled server processing gate.')) return;
    await api(`/api/admin/receptionist/privacy/deletions/${encodeURIComponent(button.dataset.privacyApprove)}/approve`, { method: 'POST', body: JSON.stringify({ confirmation: 'DELETE' }) });
  } else if (button.dataset.privacyReject) {
    if (!window.confirm('Reject this deletion request?')) return;
    await api(`/api/admin/receptionist/privacy/deletions/${encodeURIComponent(button.dataset.privacyReject)}/reject`, { method: 'POST', body: '{}' });
  } else if (button.dataset.privacyProcess) {
    if (!state.privacyDeletionEnabled || !window.confirm('Run the approved, idempotent deletion tasks now? External effects will be recorded and verified.')) return;
    await api(`/api/admin/receptionist/privacy/deletions/${encodeURIComponent(button.dataset.privacyProcess)}/process`, { method: 'POST', body: '{}' });
  } else if (button.dataset.privacyOutcome) {
    const outcome = window.prompt('Enter deletion_verified or not_recallable only after checking the provider:');
    if (!['deletion_verified', 'not_recallable'].includes(outcome)) return;
    if (!window.confirm(`Record external outcome: ${outcome}?`)) return;
    await api(`/api/admin/receptionist/privacy/deletions/${encodeURIComponent(button.dataset.privacyOutcome)}/tasks/${encodeURIComponent(button.dataset.privacyTask)}/outcome`, {
      method: 'POST', body: JSON.stringify({ outcome, confirmation: 'VERIFIED' })
    });
  }
  await loadPrivacy();
}

async function previewRetention(event) {
  event.preventDefault();
  const result = await api('/api/admin/receptionist/privacy/retention-preview', { method: 'POST', body: JSON.stringify({ retentionDays: Number($('#retention-days').value) }) });
  $('#retention-preview-results').innerHTML = `<p>Records older than ${esc(result.proposedDays)} days · deletion performed: no</p>${table(['Data category', 'Matching records'], Object.entries(result.recordsOlderThanCutoff || {}).map(([key, value]) => [esc(humanize(key)), esc(value)]))}`;
  $('#retention-preview-note').textContent = 'Preview recorded in the admin audit log. No deletion occurred and no retention setting changed.';
}

function renderControls() {
  const flags = state.flags;
  if (!flags) return;
  const labels = {
    assistant_enabled: 'Assistant', text_enabled: 'Text conversations', live_enabled: 'Live voice', prototype_enabled: 'Prototype', google_writes_enabled: 'Google Calendar writes',
    receptionist_inquiries_enabled: 'Public inquiry submission', receptionist_availability_enabled: 'Calendar availability', receptionist_booking_enabled: 'Appointment booking',
    receptionist_changes_enabled: 'Rescheduling and cancellation', receptionist_transactional_emails_enabled: 'Transactional emails', receptionist_reminders_enabled: 'Appointment reminders',
    receptionist_appointment_recovery_enabled: 'Appointment recovery (email verification)',
    receptionist_owner_notifications_enabled: 'Owner notifications', receptionist_activity_summaries_enabled: 'Aggregate activity summaries'
  };
  const keys = Object.keys(labels);
  $('#flag-controls').innerHTML = keys.map((key) => `<label><span>${esc(labels[key])}<code class="flag-key">${esc(key)}</code></span><input type="checkbox" data-flag="${esc(key)}" ${flags[key] ? 'checked' : ''}></label>`).join('');
  renderLimits();
}

function renderLimits() {
  const limits = state.limits;
  if (!limits) return;
  $('#limit-daily').value = (Number(limits.dailyCapUsdMicros) / 1_000_000).toFixed(2);
  $('#limit-monthly').value = (Number(limits.monthlyCapUsdMicros) / 1_000_000).toFixed(2);
  $('#limit-live-session').value = String(limits.liveSessionSeconds);
  $('#limit-live-session').max = String(limits.maxLiveSessionSeconds);
  $('#limits-result').textContent = `Approved maxima: daily $${money(limits.maxDailyCapUsdMicros)} · calendar month $${money(limits.maxMonthlyCapUsdMicros)} · Live ${limits.maxLiveSessionSeconds}s · voice ${limits.maxConcurrentLiveSessions || '—'} concurrent (${limits.maxLiveSessionsPerOwner || '—'} per visitor) · chat ${limits.chatRateLimit || '—'}/${limits.globalChatRateLimit || '—'} global per window`;
}

async function saveLimits() {
  const daily = Number($('#limit-daily').value);
  const monthly = Number($('#limit-monthly').value);
  const liveSessionSeconds = Number($('#limit-live-session').value);
  const result = await api('/api/admin/limits', {
    method: 'PATCH',
    body: JSON.stringify({
      dailyCapUsdMicros: Math.round(daily * 1_000_000),
      monthlyCapUsdMicros: Math.round(monthly * 1_000_000),
      liveSessionSeconds
    })
  });
  state.limits = result;
  renderLimits();
  $('#limits-result').textContent = `Saved · daily $${money(result.dailyCapUsdMicros)} · calendar month $${money(result.monthlyCapUsdMicros)} · Live ${result.liveSessionSeconds}s`;
}

async function saveFlags() {
  const flags = Object.fromEntries($$('#flag-controls input[data-flag]').map((input) => [input.dataset.flag, input.checked]));
  const result = await api('/api/admin/flags', { method: 'PATCH', body: JSON.stringify({ flags }) });
  state.flags = result.flags;
  state.status.flags = result.flags;
  $('#flags-result').textContent = 'Controls saved.';
  renderOverview();
}

function renderPersona() {
  if (!state.flags) return;
  $('#persona').value = state.flags.persona || '';
}

async function savePersona() {
  const persona = $('#persona').value;
  const result = await api('/api/admin/persona', { method: 'PATCH', body: JSON.stringify({ persona }) });
  state.flags.persona = result.persona;
  $('#persona-result').textContent = 'Personality saved.';
}

function renderCost(data) {
  const budget = data.budget;
  $('#cost-summary').innerHTML = cards([
    { label: 'Daily (USD)', value: money(budget.dailyUsdMicros), sub: `cap ${money(budget.dailyCapUsdMicros)}` },
    { label: 'Calendar month (USD)', value: money(budget.monthlyUsdMicros), sub: `cap ${money(budget.monthlyCapUsdMicros)}` },
    { label: 'Daily remaining', value: money(budget.dailyRemainingUsdMicros), sub: budget.allowed ? 'until 00:00 UTC' : 'daily cap reached' },
    { label: 'Monthly remaining', value: money(budget.monthlyRemainingUsdMicros), sub: budget.allowed ? 'until next month (UTC)' : 'monthly cap reached' }
  ]);
  $('#cost-events').innerHTML = table(
    ['Time', 'Provider', 'Model', 'Capability', 'In', 'Out', 'USD'],
    (data.events || []).map((event) => [
      time(event.created_at), esc(event.provider), esc(event.model || '—'), esc(event.capability),
      esc(event.input_tokens), esc(event.output_tokens), money(event.usd_micros)
    ])
  );
}

async function loadSessions() {
  const data = await api('/api/admin/sessions');
  $('#session-list').innerHTML = table(
    ['Session', 'Locale', 'Turns', 'Messages', 'Updated', ''],
    (data.sessions || []).map((session) => [
      `<code>${esc(session.id)}</code>`, esc(session.locale), esc(session.turnCount), esc(session.messageCount), time(session.updatedAt),
      `<button data-session="${esc(session.id)}">View</button>`
    ])
  );
  $$('#session-list button[data-session]').forEach((button) => button.addEventListener('click', async () => {
    const result = await api(`/api/admin/sessions/${encodeURIComponent(button.dataset.session)}`);
    $('#session-detail').textContent = JSON.stringify(result, null, 2);
  }));
}

async function loadKnowledge() {
  const data = await api('/api/admin/knowledge');
  $('#knowledge-meta').innerHTML = cards([
    { label: 'Chunks', value: String(data.corpus.chunks), sub: data.corpus.contentHash },
    { label: 'Overrides', value: String(data.overrides?.length || 0), sub: 'draft only; not applied to retrieval yet' }
  ]);
  $('#knowledge-overrides').innerHTML = table(
    ['Chunk', 'Title', 'Status', 'Updated', ''],
    (data.overrides || []).map((item) => [
      `<code>${esc(item.chunk_id)}</code>`, esc(item.title || '—'), esc(item.status), time(item.updated_at),
      `<button class="danger" data-delete-override="${esc(item.chunk_id)}">Delete</button>`
    ])
  );
  $$('#knowledge-overrides button[data-delete-override]').forEach((button) => button.addEventListener('click', async () => {
    if (!window.confirm(`Delete override ${button.dataset.deleteOverride}?`)) return;
    await api(`/api/admin/knowledge/overrides/${encodeURIComponent(button.dataset.deleteOverride)}`, { method: 'DELETE' });
    await loadKnowledge();
  }));
  window.__knowledgeData = data;
}

async function saveOverride() {
  const chunkId = $('#override-id').value.trim();
  const title = $('#override-title').value.trim();
  const text = $('#override-text').value.trim();
  const status = $('#override-status').value;
  const tags = $('#override-tags').value.split(',').map((tag) => tag.trim()).filter(Boolean);
  const result = await api('/api/admin/knowledge/overrides', {
    method: 'POST',
    body: JSON.stringify({ chunkId, title, text, status, tags })
  });
  $('#override-result').textContent = `Saved ${chunkId} as ${status}.`;
  window.__knowledgeOverrides = result.overrides;
  await loadKnowledge();
}

async function searchKnowledge() {
  const q = $('#knowledge-query').value.trim();
  if (!q) return;
  const data = await api(`/api/admin/knowledge?q=${encodeURIComponent(q)}`);
  $('#knowledge-results').innerHTML = table(
    ['Score', 'Chunk', 'Title', 'Route'],
    (data.search || []).map((result) => [esc(result.score), `<code>${esc(result.id)}</code>`, esc(result.title), esc(result.route)])
  );
}

async function loadIntegrations() {
  const data = await api('/api/admin/receptionist/health');
  const items = data.integrations || {};
  const oauth = items.googleOAuth || {};
  $('#integration-status').innerHTML = cards([
    { label: 'Google OAuth', value: humanize(oauth.state), sub: `${oauth.configured ? 'configured' : 'not configured'} · ${oauth.authorized || 'authorization unverified'} · ${oauth.refreshTokenHealth || 'refresh-token health unverified'}` },
    { label: 'Calendar availability', value: humanize(items.calendar?.state), sub: `${items.calendar?.configured ? 'calendar configured' : 'calendar unavailable'} · ${items.calendar?.availabilityCheck || 'availability check not run'} · no event content exposed` },
    { label: 'Google Meet', value: humanize(items.googleMeet?.state), sub: items.googleMeet?.reason || 'Meet creation unverified' },
    { label: 'Resend', value: humanize(items.resend?.state), sub: `${items.resend?.configured ? 'configured' : 'not configured'} · delivery ${items.resend?.deliveryEnabled ? 'enabled by server config' : 'disabled'} · recipient ${items.resend?.recipientConfigured ? 'configured' : 'not configured'}` },
    { label: 'D1', value: humanize(items.d1?.state), sub: items.d1?.operational ? 'read query succeeded' : 'health query unavailable' },
    { label: 'Google Sheets', value: humanize(items.googleSheets?.state), sub: `${items.googleSheets?.configured ? 'configured' : 'not configured'} · sync ${items.googleSheets?.syncEnabled ? 'enabled' : 'disabled'} · state ${items.googleSheets?.verified ? 'verified' : 'unverified'}` }
  ]);
  const granted = oauth.grantedScopes || [];
  const required = oauth.requiredCalendarScopes || [];
  const missing = oauth.missingCalendarScopes || [];
  $('#integration-scope-details').innerHTML = `<h3>Calendar authorization scopes</h3>${table(['Granted scopes', 'Required scopes', 'Missing scopes'], [[
    granted.length ? granted.map(esc).join('<br>') : 'Unavailable / unverified',
    required.length ? required.map(esc).join('<br>') : 'Unavailable',
    missing.length ? missing.map(esc).join('<br>') : (oauth.authorized === 'authorized' ? 'None reported' : 'Unverified')
  ]])}<p class="muted">OAuth mode: ${esc(oauth.oauthMode || 'unverified')}. No credentials, token values, Calendar content, or provider writes are shown.</p>`;
}

async function loadCRM() {
  const crm = await api('/api/admin/crm');
  const counts = crm.crm?.counts || {};
  $('#crm-summary').innerHTML = cards([
    { label: 'Google Sheets CRM', value: crm.configured ? crm.crm?.title || 'configured' : 'Unavailable', sub: `${crm.crm?.tabs?.length || 0} tabs` },
    ...Object.entries(counts).map(([tab, count]) => ({ label: tab, value: String(count), sub: 'records (provider summary)' }))
  ]);
}

async function loadAudit() {
  const data = await api('/api/admin/audit');
  $('#audit-list').innerHTML = table(
    ['Time', 'Actor', 'Action', 'Detail'],
    (data.audit || []).map((item) => [time(item.created_at), esc(item.actor), esc(item.action), `<code>${esc(item.detail)}</code>`])
  );
  $('#ops-list').innerHTML = table(
    ['Time', 'Level', 'Event', 'Detail'],
    (data.events || []).map((item) => [time(item.created_at), esc(item.level), esc(item.event), `<code>${esc(item.detail)}</code>`])
  );
}

async function loadBeta() {
  const data = await api('/api/admin/beta-testers');
  $('#beta-status').innerHTML = cards([
    { label: 'Access mode', value: data.publicAccess ? 'public' : data.betaAccessRequired ? 'required' : 'local key', sub: data.publicAccess ? 'no beta key required' : 'private-beta credentials' },
    { label: 'Active testers', value: String((data.testers || []).filter((item) => item.status === 'active').length), sub: `of ${data.testers?.length || 0} total` }
  ]);
  $('#beta-testers').innerHTML = table(
    ['Created', 'Label', 'Key prefix', 'Status', 'Last used', ''],
    (data.testers || []).map((item) => [
      time(item.created_at), esc(item.label), `<code>${esc(item.key_prefix)}</code>`, esc(item.status),
      item.last_used_at ? time(item.last_used_at) : '—',
      item.status === 'active' ? `<button class="danger" data-revoke-beta="${esc(item.id)}">Revoke</button>` : ''
    ])
  );
  $$('#beta-testers button[data-revoke-beta]').forEach((button) => button.addEventListener('click', async () => {
    if (!window.confirm(`Revoke legacy beta key for this tester?`)) return;
    await api(`/api/admin/beta-testers/${encodeURIComponent(button.dataset.revokeBeta)}/revoke`, { method: 'POST', body: '{}' });
    await loadBeta();
  }));
}

async function createBeta() {
  const label = $('#beta-label').value.trim();
  if (!label) return showError('Enter a tester label');
  const result = await api('/api/admin/beta-testers', { method: 'POST', body: JSON.stringify({ label }) });
  $('#beta-key').value = result.key;
  $('#beta-key-wrap').hidden = false;
  $('#beta-result').textContent = `Created ${result.tester.label}. Copy the key now.`;
  $('#beta-label').value = '';
  await loadBeta();
}

async function loadTab(tab) {
  showError('');
  state.active = tab;
  $$('nav button').forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));
  $$('.panel').forEach((panel) => panel.classList.add('hidden'));
  $(`#tab-${tab}`).classList.remove('hidden');
  $('#page-title').textContent = $(`nav button[data-tab="${tab}"]`).textContent;
  try {
    if (tab === 'overview') {
      state.status = await api('/api/admin/status');
      state.flags = state.status.flags;
      $('#worker-note').textContent = `${state.status.environment} · ${state.status.version} · ${state.status.models.text} / ${state.status.models.live}`;
      await loadReceptionistOverview();
    } else if (tab === 'inquiries') {
      await loadInquiries();
    } else if (tab === 'appointments') {
      await loadAppointments();
    } else if (tab === 'scheduling') {
      await loadScheduling();
    } else if (tab === 'notifications') {
      await loadNotifications();
    } else if (tab === 'reconciliation') {
      await loadReconciliation();
    } else if (tab === 'privacy') {
      await loadPrivacy();
    } else if (tab === 'controls') {
      if (!state.flags) state.flags = (await api('/api/admin/flags')).flags;
      state.limits = await api('/api/admin/limits');
      renderControls();
    } else if (tab === 'beta') {
      await loadBeta();
    } else if (tab === 'persona') {
      if (!state.flags) state.flags = (await api('/api/admin/flags')).flags;
      renderPersona();
    } else if (tab === 'cost') {
      renderCost(await api('/api/admin/cost'));
    } else if (tab === 'sessions') {
      await loadSessions();
    } else if (tab === 'knowledge') {
      await loadKnowledge();
    } else if (tab === 'integrations') {
      await loadIntegrations();
    } else if (tab === 'crm') {
      await loadCRM();
    } else if (tab === 'audit') {
      await loadAudit();
    }
  } catch (error) {
    showError(String(error.message || error));
  }
}

$$('nav button').forEach((button) => button.addEventListener('click', () => loadTab(button.dataset.tab)));
$('#refresh').addEventListener('click', () => loadTab(state.active));
$('#refresh-receptionist-overview').addEventListener('click', () => loadReceptionistOverview().catch((error) => showError(error.message)));
$('#save-flags').addEventListener('click', () => saveFlags().catch((error) => showError(error.message)));
$('#create-beta').addEventListener('click', () => createBeta().catch((error) => showError(error.message)));
$('#copy-beta-key').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#beta-key').value);
    $('#beta-result').textContent = 'Legacy beta key copied.';
  } catch {
    $('#beta-key').select();
    $('#beta-result').textContent = 'Select and copy the key manually.';
  }
});
$('#save-limits').addEventListener('click', () => saveLimits().catch((error) => showError(error.message)));
$('#save-persona').addEventListener('click', () => savePersona().catch((error) => showError(error.message)));
$('#knowledge-search').addEventListener('click', () => searchKnowledge().catch((error) => showError(error.message)));
$('#save-override').addEventListener('click', () => saveOverride().catch((error) => showError(error.message)));
$('#refresh-integrations').addEventListener('click', () => loadIntegrations().catch((error) => showError(error.message)));
$('#inquiry-filter').addEventListener('change', () => loadInquiries().catch((error) => showError(error.message)));
$('#appointment-period').addEventListener('change', () => loadAppointments().catch((error) => showError(error.message)));
$('#appointment-filter').addEventListener('change', () => loadAppointments().catch((error) => showError(error.message)));
$('#schedule-form').addEventListener('submit', (event) => saveScheduling(event).catch((error) => showError(error.message)));
$('#notification-form').addEventListener('submit', (event) => saveNotifications(event).catch((error) => showError(error.message)));
$('#notification-preview-select').addEventListener('change', renderNotificationPreview);
$('#retention-preview-form').addEventListener('submit', (event) => previewRetention(event).catch((error) => showError(error.message)));
$('#retention-policy-form').addEventListener('submit', (event) => saveRetentionProposal(event).catch((error) => showError(error.message)));
$('#approve-retention-policy').addEventListener('click', () => approveRetentionProposal().catch((error) => showError(error.message)));
$('#privacy-deletion-cases').addEventListener('click', (event) => handlePrivacyDeletionAction(event).catch((error) => showError(error.message)));
$('#add-unavailable-date').addEventListener('click', () => {
  const date = $('#unavailable-date').value;
  if (!date) return showError('Select an unavailable date.');
  if (!state.receptionistPolicy.unavailableDates.includes(date)) state.receptionistPolicy.unavailableDates.push(date);
  state.receptionistPolicy.unavailableDates.sort();
  $('#unavailable-date').value = '';
  renderScheduleLists();
});
$('#add-vacation').addEventListener('click', () => {
  const startDate = $('#vacation-start').value;
  const endDate = $('#vacation-end').value;
  if (!startDate || !endDate || endDate < startDate) return showError('Select a valid vacation start and end date.');
  state.receptionistPolicy.vacationPeriods.push({ startDate, endDate });
  state.receptionistPolicy.vacationPeriods.sort((a, b) => a.startDate.localeCompare(b.startDate));
  $('#vacation-start').value = '';
  $('#vacation-end').value = '';
  renderScheduleLists();
});
$('#exception-closed').addEventListener('change', () => {
  $('#exception-opens').disabled = $('#exception-closed').checked;
  $('#exception-closes').disabled = $('#exception-closed').checked;
});
$('#add-exception').addEventListener('click', () => {
  const date = $('#exception-date').value;
  const closed = $('#exception-closed').checked;
  if (!date) return showError('Select an exception date.');
  const exception = closed ? { date, closed } : { date, closed, opens: $('#exception-opens').value, closes: $('#exception-closes').value };
  if (!closed && (!exception.opens || !exception.closes || exception.closes <= exception.opens)) return showError('Provide valid exception hours.');
  if (state.receptionistPolicy.scheduleExceptions.some((item) => item.date === date)) return showError('Only one schedule exception is allowed per date.');
  state.receptionistPolicy.scheduleExceptions.push(exception);
  state.receptionistPolicy.scheduleExceptions.sort((a, b) => a.date.localeCompare(b.date));
  $('#exception-date').value = '';
  $('#exception-closed').checked = false;
  $('#exception-opens').disabled = false;
  $('#exception-closes').disabled = false;
  renderScheduleLists();
});
$('#reauth').addEventListener('click', () => { location.href = '/auth/google/start?reauth=1'; });
$('#logout').addEventListener('click', () => logout().catch((error) => showError(error.message)));
$('#revoke-all').addEventListener('click', () => revokeAll().catch((error) => showError(error.message)));

loadSession();
loadTab('overview');
