import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmailService } from '../src/integrations/email/index.js';
import { appointmentCancelled, appointmentConfirmation, appointmentRecoveryVerification, appointmentReminder, appointmentRescheduled, inquiryAcknowledgement, internalAppointment, internalInquiry } from '../src/integrations/email/templates.js';
import { appointmentCalendarInvite, calendarAttachment } from '../src/integrations/email/calendar-invite.js';

function config(overrides = {}) {
  return {
    email: {
      provider: 'resend',
      sendEnabled: false,
      resendApiKey: 're_test',
      resendFrom: 'Nupa <appointments@mail.example.test>',
      internalTo: 'admin@example.test',
      webhookSecret: '',
      maxAttempts: 3,
      retryBaseMs: 1000,
      ...overrides
    }
  };
}

test('email templates escape visitor content and include the AI disclosure', () => {
  const template = inquiryAcknowledgement({
    contact: { full_name: '<script>alert(1)</script>', email: 'visitor@example.test' },
    inquiry: { id: 'inq-1', summary: '<img src=x onerror=alert(1)>', inquiry_type: 'general' }
  });
  assert.match(template.subject, /inquiry received/);
  assert.equal(template.html.includes('<script>'), false);
  assert.match(template.html, /&lt;script&gt;/);
  assert.match(template.text, /Nupa is an independent AI portfolio assistant operated by Nour Chkair/);
  assert.match(template.text, /does not speak for him/);
  assert.doesNotMatch(template.text, /AI Nour|AI representation/);
});


test('owner inquiry notification includes the visitor details needed to reply', () => {
  const template = internalInquiry({
    contact: { full_name: 'Jane Visitor', email: 'jane@example.test', organization: 'Acme Studio' },
    inquiry: { id: 'inquiry-123', inquiry_type: 'consulting', summary: 'We need help with a CRM rollout.', created_at: Date.UTC(2026, 11, 11, 16, 0) }
  });
  assert.match(template.subject, /Jane Visitor/);
  assert.match(template.text, /jane@example\.test/);
  assert.match(template.text, /Acme Studio/);
  assert.match(template.text, /We need help with a CRM rollout\./);
  assert.match(template.text, /inquiry-123/);
  assert.match(template.text, /Reply directly to this email/);
});

test('owner appointment notification names the visitor and includes the company note', () => {
  const template = internalAppointment({
    contact: { full_name: 'Jane Visitor', email: 'jane@example.test', organization: 'Acme Studio' },
    booking: { id: 'booking-123', start_utc: Date.UTC(2026, 11, 14, 14, 0), timezone: 'America/Toronto' },
    event: 'confirmed'
  });
  assert.match(template.subject, /Jane Visitor/);
  assert.match(template.text, /Acme Studio/);
  assert.match(template.text, /booking-123/);
});

test('appointment template includes the unique Meet link when present', () => {
  const template = appointmentConfirmation({
    contact: { full_name: 'Synthetic Visitor' },
    booking: { id: 'b1', startUtc: Date.UTC(2026, 11, 22, 15, 0, 0), endUtc: Date.UTC(2026, 11, 22, 15, 20, 0), timezone: 'America/Toronto', meetLink: 'https://meet.google.com/test-abc' }
  });
  assert.match(template.text, /meet\.google\.com\/test-abc/);
  assert.match(template.html, /Google Meet/);
  assert.match(template.text, /20 minutes/);
  assert.match(template.text, /Appointment reference: b1/);
});

test('all requested visitor templates have English and French fixed copy', () => {
  const booking = { id: 'booking-12345678', revision: 2, startUtc: Date.UTC(2026, 11, 22, 15), endUtc: Date.UTC(2026, 11, 22, 15, 20), timezone: 'America/Toronto', meetLink: 'https://meet.google.com/test-abc' };
  for (const locale of ['en', 'fr']) {
    const contact = { full_name: 'Synthetic Visitor', locale };
    const templates = [
      inquiryAcknowledgement({ contact, inquiry: { summary: 'Synthetic summary' } }),
      appointmentConfirmation({ contact, booking }),
      appointmentRescheduled({ contact, booking }),
      appointmentCancelled({ contact, booking }),
      appointmentReminder({ contact, booking, leadHours: 24 }),
      appointmentReminder({ contact, booking, leadHours: 1 }),
      appointmentRecoveryVerification({ code: '123456', locale })
    ];
    for (const template of templates) {
      assert.ok(template.subject.length > 0);
      assert.ok(template.text.length > 0);
      assert.match(template.html, /<html>/);
    }
    assert.match(templates[1].text, locale === 'fr' ? /rendez-vous/i : /appointment with Nour is confirmed/i);
    assert.match(templates.at(-1).text, /123456/);
  }
});

test('iCalendar requests are stable, UTC-correct, sequenced, timezone-labelled and cancellable', () => {
  const startUtc = Date.UTC(2026, 11, 22, 15, 0);
  const booking = { id: 'booking-12345678', revision: 1, startUtc, endUtc: startUtc + 20 * 60_000, timezone: 'America/Toronto', meetLink: 'https://meet.google.com/test-abc' };
  const initial = appointmentCalendarInvite({ booking, attendee: 'visitor@example.test', now: startUtc - 86_400_000 });
  const update = appointmentCalendarInvite({ booking: { ...booking, revision: 2, startUtc: startUtc + 3_600_000, endUtc: startUtc + 80 * 60_000 }, attendee: 'visitor@example.test', now: startUtc });
  const cancel = appointmentCalendarInvite({ booking: { ...booking, revision: 2 }, attendee: 'visitor@example.test', method: 'CANCEL', now: startUtc });
  assert.match(initial, /METHOD:REQUEST/);
  assert.match(initial, /DTSTART:20261222T150000Z/);
  assert.match(initial, /DTEND:20261222T152000Z/);
  assert.match(initial, /X-WR-TIMEZONE:America\/Toronto/);
  assert.match(initial, /ATTENDEE:mailto:visitor@example\.test/);
  assert.match(initial, /meet\.google\.com\/test-abc/);
  assert.match(initial, /SEQUENCE:0/);
  assert.equal(initial.match(/UID:[^\r\n]+/)[0], update.match(/UID:[^\r\n]+/)[0]);
  assert.match(update, /SEQUENCE:1/);
  assert.match(update, /DTSTART:20261222T160000Z/);
  assert.match(cancel, /METHOD:CANCEL/);
  assert.match(cancel, /STATUS:CANCELLED/);
  assert.match(cancel, /SEQUENCE:1/);
  assert.ok(initial.endsWith('\r\n'));
  for (const line of initial.trim().split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75);
  const [attachment] = calendarAttachment(booking, 'visitor@example.test', 'REQUEST', startUtc);
  assert.equal(attachment.filename, 'nupa-appointment.ics');
  assert.match(atob(attachment.content), /BEGIN:VCALENDAR/);
  assert.match(attachment.content_type, /text\/calendar/);
});

test('dry-run email sends nothing and reports a dry-run status', async () => {
  let called = false;
  const service = createEmailService({
    config: config({ sendEnabled: false }),
    fetchImpl: async () => { called = true; return new Response('{}'); }
  });
  const result = await service.send({ to: 'visitor@example.test', subject: 'Test', text: 'Hello' });
  assert.equal(result.status, 'dry_run');
  assert.equal(called, false);
});

test('Resend delivery uses the Idempotency-Key header and returns the provider id', async () => {
  let request;
  const service = createEmailService({
    config: config({ sendEnabled: true }),
    fetchImpl: async (url, options) => {
      request = { url, options };
      return new Response(JSON.stringify({ id: 'email_123' }), { status: 200 });
    }
  });
  const result = await service.send({
    to: 'visitor@example.test',
    subject: 'Test',
    text: 'Hello',
    dedupeKey: 'inquiry-ack:inq-1'
  });
  assert.equal(result.status, 'accepted');
  assert.equal(result.id, 'email_123');
  assert.equal(request.url, 'https://api.resend.com/emails');
  assert.equal(request.options.headers['Idempotency-Key'], 'inquiry-ack:inq-1');
});


test('Resend owner notifications use the visitor as reply-to and keep the verified sender domain', async () => {
  let request;
  const service = createEmailService({
    config: config({ sendEnabled: true }),
    fetchImpl: async (_url, options) => { request = JSON.parse(options.body); return Response.json({ id: 'email_owner' }); }
  });
  const result = await service.send({
    to: 'owner@example.test', subject: 'New inquiry', text: 'Visitor details',
    replyTo: 'visitor@example.test', fromName: 'Synthetic Visitor'
  });
  assert.equal(result.status, 'accepted');
  assert.deepEqual(request.reply_to, ['visitor@example.test']);
  assert.equal(request.from, 'Synthetic Visitor via Nupa <appointments@mail.example.test>');
});

test('Resend sends iCalendar attachment content and does not claim delivery', async () => {
  let request;
  const service = createEmailService({
    config: config({ sendEnabled: true }),
    fetchImpl: async (_url, options) => { request = JSON.parse(options.body); return Response.json({ id: 'email_ics' }); }
  });
  const result = await service.send({ to: 'visitor@example.test', subject: 'Invite', text: 'Calendar invite', attachments: [{ filename: 'nupa.ics', content: 'QkVHSU46VkNBTEVOREFS', content_type: 'text/calendar' }] });
  assert.equal(result.status, 'accepted');
  assert.equal(result.id, 'email_ics');
  assert.equal(request.attachments[0].filename, 'nupa.ics');
  assert.notEqual(result.status, 'delivered');
});

test('Resend network timeout is explicitly uncertain and not reported as failed or delivered', async () => {
  const service = createEmailService({ config: config({ sendEnabled: true }), fetchImpl: async () => { throw new Error('synthetic timeout'); } });
  await assert.rejects(() => service.send({ to: 'visitor@example.test', subject: 'Test', text: 'Hello' }), (error) => error.code === 'RESEND_OUTCOME_UNCERTAIN' && error.details.uncertain === true);
});

test('Resend failure surfaces a stable integration error', async () => {
  const service = createEmailService({
    config: config({ sendEnabled: true }),
    fetchImpl: async () => new Response(JSON.stringify({ name: 'daily_quota_exceeded' }), { status: 429 })
  });
  await assert.rejects(
    () => service.send({ to: 'visitor@example.test', subject: 'Test', text: 'Hello' }),
    (error) => error.code === 'RESEND_SEND_FAILED' && error.details.providerStatus === 429
  );
});

test('Resend webhook verification accepts a valid Svix signature and rejects tampering', async () => {
  const secret = `whsec_${Buffer.from('phase3-test-secret').toString('base64')}`;
  const service = createEmailService({ config: config({ webhookSecret: secret }) });
  const rawBody = JSON.stringify({ type: 'email.delivered', data: { email_id: 'email_123' } });
  const id = 'msg_123';
  const timestamp = Math.floor(Date.now() / 1000);
  const keyBytes = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = Buffer.from(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`))).toString('base64');
  const event = await service.verifyWebhook({
    rawBody,
    headers: { 'svix-id': id, 'svix-timestamp': String(timestamp), 'svix-signature': `v1,${sig}` },
    secret
  });
  assert.equal(event.type, 'email.delivered');
  await assert.rejects(() => service.verifyWebhook({
    rawBody: rawBody.replace('delivered', 'bounced'),
    headers: { 'svix-id': id, 'svix-timestamp': String(timestamp), 'svix-signature': `v1,${sig}` },
    secret
  }), /signature/);
});
