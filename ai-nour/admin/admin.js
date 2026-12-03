const state = {
  status: null,
  flags: null,
  limits: null,
  cost: null,
  active: 'overview'
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const money = (micros) => `$${(Number(micros || 0) / 1_000_000).toFixed(4)}`;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const time = (value) => value ? new Date(Number(value)).toLocaleString() : '—';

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

function renderControls() {
  const flags = state.flags;
  if (!flags) return;
  const keys = ['assistant_enabled', 'text_enabled', 'live_enabled', 'prototype_enabled', 'google_writes_enabled'];
  $('#flag-controls').innerHTML = keys.map((key) => `<label><span>${esc(key)}${key === 'google_writes_enabled' ? ' <span class="muted">(leave off in the prototype)</span>' : ''}</span><input type="checkbox" data-flag="${esc(key)}" ${flags[key] ? 'checked' : ''}></label>`).join('');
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
  const data = await api('/api/admin/integrations?force=1');
  const g = data.google || {};
  const section = (name, item) => ({
    label: name,
    value: item?.ok ? 'OK' : 'FAILED',
    sub: item?.ok
      ? [item.title, item.summary, item.draftCount !== undefined ? `${item.draftCount} drafts` : '', item.knowledgeFolder ? 'folders found' : ''].filter(Boolean).join(' · ')
      : (item?.error || 'not configured')
  });
  $('#integration-status').innerHTML = cards([
    { label: 'Configured OAuth mode', value: g.oauthMode || 'unknown', sub: 'Verify publishing status in Google Cloud Console' },
    { label: 'OAuth token', value: g.token?.ok ? 'OK' : 'FAILED', sub: g.token?.ok ? `${g.token.scopes?.length || 0} scopes` : (g.token?.error || '') },
    section('Sheets', g.sheets),
    section('Calendar', g.calendar),
    { label: 'Calendar permissions', value: g.calendarAuthorization?.ok ? 'Sufficient' : 'Missing / unverified', sub: `${g.calendarAuthorization?.requiredScopes?.length || 0} required scopes` },
    section('Drive', g.drive),
    section('Gmail', g.gmail)
  ]);
  const allow = Boolean(state.status?.google?.allowSyntheticWrites);
  $('#synthetic-test').disabled = !allow;
  $('#synthetic-test').title = allow ? 'Runs and cleans up synthetic Google objects' : 'Disabled by ALLOW_SYNTHETIC_WRITES';
}

async function runSynthetic() {
  $('#synthetic-result').textContent = 'Running synthetic test…';
  try {
    const result = await api('/api/admin/integrations/synthetic', { method: 'POST', body: '{}' });
    $('#synthetic-result').textContent = JSON.stringify(result, null, 2);
  } catch (error) {
    $('#synthetic-result').textContent = String(error.message || error);
  }
}

async function syncCrmSheet() {
  if (!window.confirm('Export all D1 CRM rows to the approved Google Sheet? Local synthetic test rows will be included.')) return;
  $('#crm-sync-result').textContent = 'Syncing…';
  const result = await api('/api/admin/crm/sync', { method: 'POST', body: '{}' });
  const totals = result.totals || {};
  $('#crm-sync-result').textContent = result.ok
    ? `Synced · ${totals.inserted || 0} inserted · ${totals.updated || 0} updated · ${totals.unchanged || 0} unchanged`
    : `Sync completed with errors · ${(result.tabs || []).filter((item) => item.error).map((item) => item.tab).join(', ')}`;
  await loadCRM();
}

const receptionistFields = {
  durationMinutes: 'Meeting duration (minutes)', weekdays: 'Days (0=Sunday, 6=Saturday; comma-separated)',
  opens: 'Opening time', closes: 'Closing time', timezone: 'Scheduling time zone',
  noticeHours: 'Minimum notice (hours)', bufferMinutes: 'Buffer (minutes)', horizonDays: 'Booking horizon (days)',
  meet: 'Google Meet', inquiryNotice: 'New inquiry notice', bookingNotice: 'Booking notice',
  rescheduleNotice: 'Reschedule notice', cancelNotice: 'Cancellation notice', dailySummary: 'Daily UTC aggregate summary',
  selfService: 'Owner-authorized rescheduling and cancellation', retentionDays: 'Proposed retention (days; blank = unset, not enforced)'
};

function renderReceptionist({ policy, recipientConfigured }) {
  const entries = Object.entries(receptionistFields).map(([key, title]) => {
    const label = document.createElement('label');
    label.textContent = title;
    const input = document.createElement('input');
    input.name = key;
    const value = policy[key];
    input.type = typeof value === 'boolean' ? 'checkbox' : ['opens', 'closes'].includes(key) ? 'time' : typeof value === 'number' || key === 'retentionDays' ? 'number' : 'text';
    if (input.type === 'checkbox') input.checked = value;
    else { input.value = value ?? ''; input.required = key !== 'retentionDays'; }
    label.append(input);
    return label;
  });
  $('#receptionist-fields').replaceChildren(...entries);
  $('#receptionist-form button').disabled = false;
  $('#receptionist-result').textContent = `Resend · private inbox ${recipientConfigured ? 'configured' : 'not configured'} · saving preferences does not activate production writes or delivery.`;
}

$('#receptionist-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const fields = [...$('#receptionist-fields').querySelectorAll('input')];
  const policy = Object.fromEntries(fields.map((input) => [input.name, input.type === 'checkbox' ? input.checked : input.name === 'weekdays' ? input.value.split(',').map((value) => value.trim() ? Number(value) : null) : input.type === 'number' ? (input.value === '' ? null : input.valueAsNumber) : input.value]));
  try {
    renderReceptionist(await api('/api/admin/receptionist', { method: 'PATCH', body: JSON.stringify(policy) }));
    $('#receptionist-result').textContent = `Saved. ${$('#receptionist-result').textContent}`;
  } catch (error) { showError(error.message); }
});

async function loadCRM() {
  const [preferences, operations] = await Promise.all([api('/api/admin/receptionist'), api('/api/admin/receptionist/operations')]);
  renderReceptionist(preferences);
  $('#receptionist-operations').innerHTML = table(['Operation', 'Action', 'State', 'Started', 'Last checked', 'Attempts', ''], (operations.operations || []).map((item) => [
    `<code>${esc(item.operationId.slice(0, 12))}…</code>`, esc(item.action), esc(item.status), time(item.createdAt), time(item.lastCheckedAt), esc(item.attempts),
    operations.reconciliationEnabled ? `<button data-reconcile="${esc(item.operationId)}">Verify Calendar state</button>` : 'Read only'
  ]));
  $$('#receptionist-operations button[data-reconcile]').forEach((button) => button.addEventListener('click', async () => {
    const result = await api(`/api/admin/receptionist/operations/${encodeURIComponent(button.dataset.reconcile)}/reconcile`, { method: 'POST', body: '{}' });
    await loadCRM();
    $('#receptionist-result').textContent = `Reconciliation status: ${result.result.status}${result.result.reason ? ` · ${result.result.reason}` : ''}`;
  }));
  const [crm, bookings, inquiries, emails] = await Promise.all([
    api('/api/admin/crm'),
    api('/api/admin/bookings'),
    api('/api/admin/inquiries'),
    api('/api/admin/email')
  ]);
  const counts = crm.crm?.counts || {};
  $('#crm-summary').innerHTML = cards([
    { label: 'CRM', value: crm.crm?.title || 'not configured', sub: `${crm.crm?.tabs?.length || 0} tabs` },
    ...Object.entries(counts).map(([tab, count]) => ({ label: tab, value: String(count), sub: 'records' })),
    { label: 'Inquiries (D1)', value: String(inquiries.inquiries?.length || 0), sub: 'synthetic/local' },
    { label: 'Email jobs', value: String(emails.jobs?.length || 0), sub: `${emails.provider} · ${emails.sendEnabled ? 'send enabled' : 'dry-run'} · ${emails.webhookConfigured ? 'webhook verified' : 'webhook not configured'}` }
  ]);
  $('#inquiry-list').innerHTML = table(
    ['Created', 'Type', 'Status', 'Summary', 'Contact', 'Owner'],
    (inquiries.inquiries || []).map((item) => [
      time(item.created_at), esc(item.inquiry_type), esc(item.status), esc(String(item.summary).slice(0, 90)),
      `<code>${esc(String(item.contact_id).slice(0, 8))}…</code>`, `<code>${esc(String(item.owner_hash).slice(0, 8))}…</code>`
    ])
  );
  $('#booking-list').innerHTML = table(
    ['Slot', 'Status', 'Meet link', 'Owner hash', 'Created'],
    (bookings.bookings || []).map((booking) => [
      esc(`${new Date(Number(booking.start_utc)).toLocaleString()} → ${new Date(Number(booking.end_utc)).toLocaleTimeString()}`),
      esc(booking.status), booking.meet_link ? '<span class="muted">present</span>' : '—', `<code>${esc(String(booking.owner_hash).slice(0, 12))}…</code>`, time(booking.created_at)
    ])
  );
  $('#email-jobs').innerHTML = table(
    ['Created', 'Kind', 'To', 'Status', 'Attempts', 'Next attempt', 'Provider ID', 'Last event', ''],
    (emails.jobs || []).map((job) => {
      const retryable = job.policy_version === 1 && ['failed', 'dead_letter'].includes(job.status);
      return [
        time(job.created_at), esc(job.kind), esc(job.to_email), esc(job.status), esc(job.attempts || 0),
        job.next_attempt_at ? time(job.next_attempt_at) : '—',
        job.provider_message_id ? `<code>${esc(String(job.provider_message_id).slice(0, 12))}…</code>` : '—',
        job.last_event_at ? time(job.last_event_at) : '—',
        retryable ? `<button data-retry-email="${esc(job.id)}">Retry</button>` : ''
      ];
    })
  );
  $$('#email-jobs button[data-retry-email]').forEach((button) => button.addEventListener('click', async () => {
    await api(`/api/admin/email/${encodeURIComponent(button.dataset.retryEmail)}/retry`, { method: 'POST', body: '{}' });
    await loadCRM();
  }));
}

async function processEmail() {
  $('#email-result').textContent = 'Processing due jobs…';
  try {
    const result = await api('/api/admin/email/process', { method: 'POST', body: '{}' });
    $('#email-result').textContent = `${result.results?.length || 0} jobs processed · send enabled: ${result.sendEnabled}`;
    await loadCRM();
  } catch (error) {
    $('#email-result').textContent = String(error.message || error);
  }
}

async function scheduleReminders() {
  $('#email-result').textContent = 'Scheduling reminders…';
  try {
    const result = await api('/api/admin/email/reminders', { method: 'POST', body: '{}' });
    $('#email-result').textContent = `${result.queued?.length || 0} reminders queued`;
    await loadCRM();
  } catch (error) {
    $('#email-result').textContent = String(error.message || error);
  }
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
      renderOverview();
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
$('#synthetic-test').addEventListener('click', () => runSynthetic());
$('#process-email').addEventListener('click', () => processEmail());
$('#schedule-reminders').addEventListener('click', () => scheduleReminders());
$('#reauth').addEventListener('click', () => { location.href = '/auth/google/start?reauth=1'; });
$('#logout').addEventListener('click', () => logout().catch((error) => showError(error.message)));
$('#revoke-all').addEventListener('click', () => revokeAll().catch((error) => showError(error.message)));

loadSession();
api('/api/admin/status').then((status) => {
  state.status = status;
  state.flags = status.flags;
  $('#worker-note').textContent = `${status.environment} · ${status.version} · ${status.models.text} / ${status.models.live}`;
  renderOverview();
}).catch((error) => showError(String(error.message || error)));

loadTab('overview');
