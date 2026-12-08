import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { createDb } from '../src/db/index.js';
import { loadConfig } from '../src/config.js';
import { productionCapabilityEnabled } from '../src/controls/receptionist-capabilities.js';
import { createPrivacyErasureService, RETENTION_DEFAULTS } from '../src/privacy/erasure.js';
import { createCrmSheetsService } from '../src/services/crm-sheets.js';
import { CRM_TABS } from '../src/services/crm-sync.js';

const migrations = new URL('../migrations/', import.meta.url);
const migrationNames = readdirSync(migrations).filter((name) => name.endsWith('.sql')).sort();
const migration = (name) => readFileSync(new URL(name, migrations), 'utf8');

function apply(sqlite, names = migrationNames) {
  for (const name of names) sqlite.exec(migration(name));
}

function memoryDb(sqlite) {
  const d1 = {
    prepare(statement) {
      const bind = (...values) => ({
        run: () => ({ meta: { changes: Number(sqlite.prepare(statement).run(...values).changes) } }),
        first: () => sqlite.prepare(statement).get(...values),
        all: () => ({ results: sqlite.prepare(statement).all(...values) })
      });
      return { ...bind(), bind };
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map((statement) => statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return { d1, db: createDb(d1) };
}

test('migrations 0015 through 0018 upgrade fresh, schema-0010, and latest receptionist databases in order', (t) => {
  const versions = migrationNames.map((name) => name.match(/^(\d{4})_/ )?.[1]);
  assert.ok(versions.every(Boolean), 'every SQL migration has a four-digit sequence');
  assert.equal(new Set(versions).size, versions.length, 'migration sequence numbers are unique');

  const fresh = new DatabaseSync(':memory:');
  t.after(() => fresh.close());
  apply(fresh);
  assert.equal(fresh.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='privacy_deletion_requests'").get()?.name, 'privacy_deletion_requests');
  assert.equal(fresh.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='google_oauth_handoffs'").get()?.name, 'google_oauth_handoffs');
  assert.ok(fresh.prepare('PRAGMA table_info(crm_operations)').all().some((column) => column.name === 'booking_details'));
  assert.deepEqual(fresh.prepare('PRAGMA foreign_key_check').all(), []);

  const from0010 = new DatabaseSync(':memory:');
  t.after(() => from0010.close());
  apply(from0010, migrationNames.filter((name) => name <= '0010_voice_gateway.sql'));
  apply(from0010, migrationNames.filter((name) => name > '0010_voice_gateway.sql'));
  assert.deepEqual(from0010.prepare('PRAGMA foreign_key_check').all(), []);

  const latestReceptionist = new DatabaseSync(':memory:');
  t.after(() => latestReceptionist.close());
  apply(latestReceptionist, migrationNames.filter((name) => name < '0015_privacy_erasure_tasks.sql'));
  assert.equal(latestReceptionist.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='privacy_deletion_tasks'").get(), undefined);
  assert.equal(latestReceptionist.prepare('PRAGMA table_info(crm_operations)').all().some((column) => column.name === 'booking_details'), false);
  latestReceptionist.exec(migration('0015_privacy_erasure_tasks.sql'));
  latestReceptionist.exec(migration('0016_booking_intent_details.sql'));
  latestReceptionist.exec(migration('0017_google_oauth_handoff.sql'));
  latestReceptionist.exec(migration('0018_privacy_retention_indexes.sql'));
  assert.deepEqual(latestReceptionist.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(latestReceptionist.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='privacy_deletion_tasks'").get()?.name, 'privacy_deletion_tasks');
  assert.ok(latestReceptionist.prepare('PRAGMA table_info(crm_operations)').all().some((column) => column.name === 'booking_details'));
  assert.ok(latestReceptionist.prepare('PRAGMA table_info(google_oauth_handoffs)').all().some((column) => column.name === 'refresh_token_cipher'));
  assert.ok(latestReceptionist.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='contacts_retention_age'").get());
});

test('production receptionist and deletion capabilities are default-deny and independent of D1 flags', () => {
  const base = { PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini' };
  const disabled = loadConfig({ ...base, APP_ENV: 'production', ENABLE_CRM_WRITES: 'true', EMAIL_SEND_ENABLED: 'true', PRIVACY_DELETION_ENABLED: 'true', PRIVACY_RETENTION_POLICY_APPROVED: 'true' });
  assert.equal(disabled.productionActivation.enabled, false);
  assert.equal(disabled.email.sendEnabled, false);
  assert.equal(disabled.privacyDeletionEnabled, false);
  assert.equal(productionCapabilityEnabled(disabled, 'booking'), false);

  const allowlisted = loadConfig({ ...base, APP_ENV: 'production', ENABLE_CRM_WRITES: 'true', EMAIL_SEND_ENABLED: 'true',
    PRODUCTION_RECEPTIONIST_ACTIVATION_ENABLED: 'true',
    PRODUCTION_RECEPTIONIST_CAPABILITIES: 'inquiries,calendar_writes,transactional_email,privacy_deletion',
    PRIVACY_DELETION_ENABLED: 'true', PRIVACY_RETENTION_POLICY_APPROVED: 'true' });
  assert.equal(productionCapabilityEnabled(allowlisted, 'inquiries'), true);
  assert.equal(productionCapabilityEnabled(allowlisted, 'booking'), false);
  assert.equal(allowlisted.email.sendEnabled, true);
  assert.equal(allowlisted.privacyDeletionEnabled, true);
  assert.equal(productionCapabilityEnabled({ ...allowlisted, productionActivation: { enabled: false, capabilities: ['privacy_deletion'] } }, 'privacy_deletion'), false);
});

test('Google Sheets deletion removes matching first-column keys and verifies the result', async () => {
  const makeSheets = (leaveRows = false) => {
    let rows = [['record_id', 'name'], ['delete-a', 'A'], ['keep', 'K'], ['delete-b', 'B']];
    return {
      get rows() { return rows; },
      async meta() { return { tabs: [{ title: 'Contacts', sheetId: 17 }] }; },
      async values() { return rows; },
      async batchUpdate(requests) {
        for (const request of requests) {
          const { startIndex, endIndex } = request.deleteDimension.range;
          if (!leaveRows) rows.splice(startIndex, endIndex - startIndex);
        }
      }
    };
  };
  const sheets = makeSheets();
  const service = createCrmSheetsService({ db: {}, config: {}, google: { sheets } });
  assert.deepEqual(await service.deleteRowsByFirstColumn('Contacts', ['delete-a', 'delete-b']), { removed: 2 });
  assert.deepEqual(sheets.rows, [['record_id', 'name'], ['keep', 'K']]);
  const failing = createCrmSheetsService({ db: {}, config: {}, google: { sheets: makeSheets(true) } });
  await assert.rejects(failing.deleteRowsByFirstColumn('Contacts', ['delete-a']), /SHEETS_DELETE_UNVERIFIED/);
});

test('automatic retention is doubly gated, D1-only, bounded, and protects active work', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  apply(sqlite);
  const { d1, db } = memoryDb(sqlite);
  const now = Date.UTC(2026, 11, 8);
  const DAY = 86_400_000;
  const old = now - 800 * DAY;
  const owner = 'c'.repeat(64);
  const googleActions = [];
  const sheetsActions = [];
  const privacy = createPrivacyErasureService({
    db,
    config: { appEnv: 'test', privacyDeletionEnabled: true, productionActivation: { enabled: true, capabilities: ['privacy_deletion'] }, google: { spreadsheetId: 'synthetic' } },
    google: { calendar: { async cancel(...args) { googleActions.push(args); } } },
    crmSheets: { async deleteRowsByFirstColumn(...args) { sheetsActions.push(args); } },
    clock: () => now
  });
  const schedule = { contactsAndInquiriesDays: 365, appointmentsAfterEndDays: 365, consentEvidenceDays: 730, emailMetadataDays: 30 };
  const addContact = async (id, createdAt = old) => db.createContact({
    id, ownerHash: owner, fullName: `Private ${id}`, email: `${id}@example.invalid`, phone: '555-0100',
    organization: 'Private Org', role: 'Visitor', timezone: 'America/Toronto', now: createdAt
  });
  const addInquiry = async (id, contactId, createdAt = old) => db.createInquiry({
    id, ownerHash: owner, contactId, summary: `Private inquiry ${id}`, now: createdAt
  });
  const addBooking = async (id, contactId, inquiryId, { endUtc = now - 400 * DAY, status = 'confirmed', updatedAt = old } = {}) => {
    await db.createBooking({
      id, ownerHash: owner, slotKey: `${id}-slot`, startUtc: endUtc - 60_000, endUtc,
      contactId, inquiryId, now: old
    });
    await d1.prepare('UPDATE bookings SET status=?,updated_at=? WHERE id=?').bind(status, updatedAt, id).run();
  };

  await addContact('retained-consent');
  await addInquiry('retained-consent-inquiry', 'retained-consent');
  await db.createConsent({ id: 'retained-consent-evidence', contactId: 'retained-consent', scope: 'contact', capturedAt: now - 400 * DAY, evidence: '{"version":"v2.1"}' });

  await addContact('fully-expired');
  await addInquiry('fully-expired-inquiry', 'fully-expired');
  await db.createConsent({ id: 'expired-consent-evidence', contactId: 'fully-expired', scope: 'store', capturedAt: old });

  await addContact('ended-appointment');
  await addInquiry('ended-appointment-inquiry', 'ended-appointment');
  await addBooking('ended-appointment-booking', 'ended-appointment', 'ended-appointment-inquiry');
  await d1.prepare("INSERT INTO appointment_recovery_challenges(id,appointment_id,code_hash,created_at,expires_at) VALUES('expired-recovery','ended-appointment-booking','hash',?,?)")
    .bind(old, old + DAY).run();

  await addContact('cancelled-appointment');
  await addInquiry('cancelled-appointment-inquiry', 'cancelled-appointment');
  await addBooking('cancelled-appointment-booking', 'cancelled-appointment', 'cancelled-appointment-inquiry', {
    endUtc: now + 20 * DAY, status: 'cancelled', updatedAt: now - 400 * DAY
  });

  await addContact('future-appointment');
  await addInquiry('future-appointment-inquiry', 'future-appointment');
  await addBooking('future-appointment-booking', 'future-appointment', 'future-appointment-inquiry', {
    endUtc: now + 20 * DAY, status: 'confirmed'
  });

  await addContact('queued-email');
  await addInquiry('queued-email-inquiry', 'queued-email');
  await db.addEmailJob({
    id: 'queued-old-inquiry-email', kind: 'inquiry_acknowledgement', toEmail: 'queued@example.invalid',
    subject: 'Synthetic', body: 'Synthetic', inquiryId: 'queued-email-inquiry', now
  });

  await addContact('uncertain-operation');
  await addInquiry('uncertain-operation-inquiry', 'uncertain-operation');
  await addBooking('uncertain-operation-booking', 'uncertain-operation', 'uncertain-operation-inquiry');
  await db.createConsent({ id: 'uncertain-operation-consent', contactId: 'uncertain-operation', scope: 'contact', capturedAt: old });
  await d1.prepare(`INSERT INTO crm_operations(id,owner_hash,request_key,action,details_hash,target_id,state,expires_at,created_at,
    booking_id,inquiry_id,contact_id) VALUES('uncertain-operation-row',?,'retention-op','booking','details','uncertain-operation-booking',
    'uncertain',?,?, 'uncertain-operation-booking','uncertain-operation-inquiry',NULL)`)
    .bind(owner, now + DAY, old).run();

  await addContact('open-deletion');
  await addInquiry('open-deletion-inquiry', 'open-deletion');
  await d1.prepare(`INSERT INTO privacy_deletion_requests(id,contact_id,subject_hash,owner_hash,request_key_hash,source,status,created_at,updated_at)
    VALUES('open-retention-request','open-deletion','subject-hash',?,'request-hash','owner','requested',?,?)`)
    .bind(owner, now, now).run();

  await privacy.proposeRetention(schedule);
  const unapproved = await privacy.runAutomaticRetention({ now });
  assert.equal(unapproved.enabled, false);
  assert.equal(unapproved.reason, 'retention_policy_not_approved');
  assert.ok(await db.getContact('fully-expired'));

  await privacy.approveRetention({ confirmation: 'APPROVE_RETENTION_POLICY' });
  const result = await privacy.runAutomaticRetention({ now });
  assert.equal(result.enabled, true);
  assert.equal(result.scope, 'nupa_database_only');
  assert.equal(result.deleted.consentEvidence, 1);
  assert.equal(result.deleted.appointments, 2);
  assert.ok(result.deleted.inquiries >= 3);
  assert.equal(result.deleted.contactsAnonymized, 1);
  assert.equal(result.deleted.contactsDeleted, 3);
  assert.equal(result.deleted.operations, 0); // the related uncertain operation is protected.

  const anonymized = await db.getContact('retained-consent');
  assert.equal(anonymized.full_name, '');
  assert.equal(anonymized.owner_hash, '');
  assert.equal(anonymized.email, null);
  assert.equal(anonymized.source, 'retention-consent-evidence');
  assert.equal((await db.listConsents('retained-consent')).length, 1);
  assert.equal(await db.getContact('fully-expired'), undefined);
  assert.equal(await db.getInquiry('fully-expired-inquiry'), undefined);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM bookings WHERE id='ended-appointment-booking'").first().total, 0);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM bookings WHERE id='cancelled-appointment-booking'").first().total, 0);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM appointment_recovery_challenges WHERE id='expired-recovery'").first().total, 0);
  assert.ok(await db.getContact('future-appointment'));
  assert.ok(await db.getContact('queued-email'));
  assert.ok(await db.getContact('uncertain-operation'));
  assert.ok(await db.getContact('open-deletion'));
  assert.equal((await db.listConsents('uncertain-operation')).length, 1);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM bookings WHERE id='future-appointment-booking'").first().total, 1);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM inquiries WHERE id IN ('queued-email-inquiry','uncertain-operation-inquiry','open-deletion-inquiry')").first().total, 3);
  assert.deepEqual(googleActions, []);
  assert.deepEqual(sheetsActions, []);
  assert.deepEqual(await privacy.retentionStatus(), {
    runAt: now,
    scope: 'nupa_database_only',
    deleted: result.deleted
  });
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);

  const disabled = createPrivacyErasureService({
    db, config: { appEnv: 'production', privacyDeletionEnabled: false, productionActivation: { enabled: true, capabilities: ['privacy_deletion'] } },
    google: null, crmSheets: null, clock: () => now
  });
  assert.equal((await disabled.runAutomaticRetention({ now })).enabled, false);
  const notAllowlisted = createPrivacyErasureService({
    db, config: { appEnv: 'production', privacyDeletionEnabled: true, productionActivation: { enabled: true, capabilities: [] } },
    google: null, crmSheets: null, clock: () => now
  });
  assert.equal((await notAllowlisted.runAutomaticRetention({ now })).reason, 'environment_or_capability_disabled');
});

test('automatic retention processes no more than its per-table batch limit and is idempotent', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  apply(sqlite);
  const { db } = memoryDb(sqlite);
  const now = Date.UTC(2026, 11, 8);
  const old = now - 500 * 86_400_000;
  const owner = 'd'.repeat(64);
  const privacy = createPrivacyErasureService({
    db,
    config: { appEnv: 'test', privacyDeletionEnabled: true, google: {} },
    google: null,
    crmSheets: null,
    clock: () => now
  });
  await privacy.proposeRetention(RETENTION_DEFAULTS);
  await privacy.approveRetention({ confirmation: 'APPROVE_RETENTION_POLICY' });
  for (const suffix of ['a', 'b']) {
    const contactId = `batch-contact-${suffix}`;
    await db.createContact({ id: contactId, ownerHash: owner, fullName: `Batch ${suffix}`, now: old });
    await db.createInquiry({ id: `batch-inquiry-${suffix}`, ownerHash: owner, contactId, summary: 'Synthetic', now: old });
  }

  const first = await privacy.runAutomaticRetention({ now, limit: 1 });
  assert.equal(first.deleted.inquiries, 1);
  assert.equal(first.deleted.contactsDeleted, 1);
  for (const value of Object.values(first.deleted)) assert.ok(value <= 1);
  const second = await privacy.runAutomaticRetention({ now, limit: 1 });
  assert.equal(second.deleted.inquiries, 1);
  assert.equal(second.deleted.contactsDeleted, 1);
  for (const value of Object.values(second.deleted)) assert.ok(value <= 1);
  const final = await privacy.runAutomaticRetention({ now, limit: 1 });
  assert.ok(Object.values(final.deleted).every((value) => value === 0));
  assert.equal((await db.receptionistPrivacyInventory()).contacts, 0);
  assert.equal((await db.receptionistPrivacyInventory()).inquiries, 0);
});

test('approved email-metadata period is configurable while queued and sending jobs remain protected', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  apply(sqlite);
  const { d1, db } = memoryDb(sqlite);
  const now = Date.UTC(2026, 11, 8);
  const createdAt = now - 40 * 86_400_000;
  await db.addEmailJob({ id: 'retained-email-job', kind: 'inquiry_acknowledgement', toEmail: 'visitor@example.invalid',
    subject: 'Synthetic', body: 'Synthetic', status: 'accepted', now: createdAt });
  await db.addEmailJob({ id: 'queued-email-job', kind: 'inquiry_acknowledgement', toEmail: 'queued@example.invalid',
    subject: 'Synthetic', body: 'Synthetic', status: 'queued', now: createdAt });
  await db.addEmailJob({ id: 'sending-email-job', kind: 'inquiry_acknowledgement', toEmail: 'sending@example.invalid',
    subject: 'Synthetic', body: 'Synthetic', status: 'sending', now: createdAt });
  await d1.prepare("UPDATE email_jobs SET updated_at=? WHERE id='sending-email-job'").bind(now).run();
  await d1.prepare("INSERT INTO email_webhook_events(id,event_type,email_id,created_at) VALUES('old-email-event','delivered','message-old',?)")
    .bind(createdAt).run();

  await db.cleanup({ now, rateWindowMs: 600_000, emailMetadataDays: 45 });
  assert.ok(await db.getEmailJob('retained-email-job'));
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM email_webhook_events WHERE id='old-email-event'").first().total, 1);
  await db.cleanup({ now, rateWindowMs: 600_000, emailMetadataDays: 30 });
  assert.equal(await db.getEmailJob('retained-email-job'), undefined);
  assert.equal((await db.getEmailJob('queued-email-job')).status, 'queued');
  assert.equal((await db.getEmailJob('sending-email-job')).status, 'sending'); // live sends are excluded from age cleanup.
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM email_webhook_events WHERE id='old-email-event'").first().total, 0);
});

test('owner-scoped request, explicit approval, verified external tasks and contact/session-only D1 erasure', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  apply(sqlite);
  const { d1, db } = memoryDb(sqlite);
  const now = Date.UTC(2026, 11, 4);
  const ownerA = 'a'.repeat(64), ownerB = 'b'.repeat(64);
  const sessionA = 'session-visitor-a', sessionA2 = 'session-visitor-a2', sessionB = 'session-visitor-b';
  for (const [id, ownerHash] of [[sessionA, ownerA], [sessionA2, ownerA], [sessionB, ownerB]]) {
    await db.createSession({ id, ownerHash, now, expiresAt: now + 86_400_000 });
  }
  const contactA = 'contact-visitor-a', contactB = 'contact-visitor-b';
  await db.createContact({ id: contactA, ownerHash: ownerA, fullName: 'Synthetic A', email: 'a@example.invalid', now });
  await db.createContact({ id: contactB, ownerHash: ownerB, fullName: 'Synthetic B', email: 'b@example.invalid', now });
  await db.createConsent({ id: 'consent-a-001', contactId: contactA, scope: 'store', capturedAt: now });
  await db.createConsent({ id: 'consent-b-001', contactId: contactB, scope: 'store', capturedAt: now });
  await db.createInquiry({ id: 'inquiry-a-001', ownerHash: ownerA, contactId: contactA, summary: 'synthetic private inquiry A', now });
  await db.createInquiry({ id: 'inquiry-b-001', ownerHash: ownerB, contactId: contactB, summary: 'synthetic private inquiry B', now });
  await db.createBooking({ id: 'booking-a-001', ownerHash: ownerA, slotKey: 'a-slot', startUtc: now + 7_200_000,
    endUtc: now + 7_800_000, inquiryId: 'inquiry-a-001', contactId: contactA, now });
  await d1.prepare("UPDATE bookings SET status='confirmed',calendar_event_id='event-a-001',revision=1 WHERE id='booking-a-001'").run();
  await db.createBooking({ id: 'booking-a-linked', ownerHash: ownerA, slotKey: 'a-linked-slot', startUtc: now + 8_000_000,
    endUtc: now + 8_600_000, inquiryId: 'inquiry-a-001', contactId: null, now });
  await d1.prepare("UPDATE bookings SET status='confirmed',calendar_event_id='event-a-linked',revision=1 WHERE id='booking-a-linked'").run();
  await db.createBooking({ id: 'booking-b-001', ownerHash: ownerB, slotKey: 'b-slot', startUtc: now + 9_000_000,
    endUtc: now + 9_600_000, inquiryId: 'inquiry-b-001', contactId: contactB, now });
  await db.addEmailJob({ id: 'queued-a-001', kind: 'inquiry_acknowledgement', toEmail: 'a@example.invalid', subject: 'synthetic', body: 'synthetic',
    dedupeKey: 'queued-a-key', inquiryId: 'inquiry-a-001', now });
  await db.addEmailJob({ id: 'queued-linked-a-001', kind: 'appointment_confirmation', toEmail: 'a@example.invalid', subject: 'synthetic', body: 'synthetic',
    dedupeKey: 'queued-linked-a-key', appointmentId: 'booking-a-linked', now });
  await db.addEmailJob({ id: 'accepted-a-001', kind: 'inquiry_acknowledgement', toEmail: 'a@example.invalid', subject: 'synthetic', body: 'synthetic',
    status: 'accepted', dedupeKey: 'accepted-a-key', inquiryId: 'inquiry-a-001', now });
  await d1.prepare("UPDATE email_jobs SET accepted_at=?,provider_message_id='msg-a-001' WHERE id='accepted-a-001'").bind(now).run();
  await d1.prepare("INSERT INTO email_webhook_events(id,event_type,email_id,created_at) VALUES('webhook-a-001','delivered','msg-a-001',?)").bind(now).run();
  await db.addEmailJob({ id: 'internal-a-001', kind: 'inquiry_internal', toEmail: 'operator@example.invalid', subject: 'synthetic', body: 'synthetic',
    status: 'accepted', dedupeKey: 'internal-a-key', inquiryId: 'inquiry-a-001', now });
  await d1.prepare("INSERT INTO crm_operations(id,owner_hash,request_key,action,details_hash,target_id,state,expires_at,created_at,inquiry_id,contact_id,calendar_event_id) VALUES('operation-a-001',?,'operation-key-a','booking','details-a','booking-a-001','done',?,?, 'inquiry-a-001',?,'event-a-001')")
    .bind(ownerA, now, now, contactA).run();
  await d1.prepare("INSERT INTO crm_operations(id,owner_hash,request_key,action,details_hash,target_id,state,expires_at,created_at,inquiry_id,contact_id) VALUES('operation-b-001',?,'operation-key-b','booking','details-b','booking-b-001','done',?,?, 'inquiry-b-001',?)")
    .bind(ownerB, now, now, contactB).run();
  await d1.prepare("INSERT INTO ops_events(level,event,detail,created_at) VALUES('info','synthetic.session.a',?,?)").bind(JSON.stringify({ sessionId: sessionA }), now).run();
  await d1.prepare("INSERT INTO ops_events(level,event,detail,created_at) VALUES('info','synthetic.session.a2',?,?)").bind(JSON.stringify({ sessionId: sessionA2 }), now).run();
  await d1.prepare("INSERT INTO action_ledger(action_key,action_type,status,payload,created_at) VALUES('chat:session-visitor-a:message-001','chat_message','complete','{}',?)").bind(now).run();
  await d1.prepare("INSERT INTO action_ledger(action_key,action_type,status,payload,created_at) VALUES('chat:session-visitor-a2:message-001','chat_message','complete','{}',?)").bind(now).run();
  await d1.prepare("INSERT INTO live_tokens(id,owner_hash,session_id,reserved_usd_micros,status,created_at,expires_at) VALUES('token-a-001',?,? ,100,'settled',?,?)")
    .bind(ownerA, sessionA, now, now + 60_000).run();
  await d1.prepare("INSERT INTO spend_reservations(id,kind,owner_hash,session_id,reserved_usd_micros,status,created_at,expires_at) VALUES('reservation-a-001','text',?,?,100,'settled',?,?)")
    .bind(ownerA, sessionA, now, now + 60_000).run();

  const eventMap = new Map([
    ['event-a-001', { id: 'event-a-001', status: 'confirmed' }],
    ['event-a-linked', { id: 'event-a-linked', status: 'confirmed' }]
  ]);
  const externalActions = [];
  let retainCalendarEvents = true;
  const google = { calendar: {
    async findEvent(id) { return eventMap.has(id) ? { found: true, event: eventMap.get(id) } : { found: false, event: null }; },
    async cancel(id, options) { externalActions.push(['calendar-delete', id, options.sendUpdates]); if (!retainCalendarEvents) eventMap.delete(id); return true; }
  } };
  const sheetDeletes = [];
  const crmSheets = { async deleteRowsByFirstColumn(tab, ids) { sheetDeletes.push([tab, [...ids]]); return { removed: ids.length }; } };
  let clock = now;
  const config = { appEnv: 'test', privacyDeletionEnabled: true, google: { spreadsheetId: 'synthetic-spreadsheet' } };
  const privacy = createPrivacyErasureService({ db, config, google, crmSheets, clock: () => clock });
  assert.deepEqual(await privacy.retentionPolicy(), {
    schedule: null,
    defaults: { contactsAndInquiriesDays: 365, appointmentsAfterEndDays: 365, consentEvidenceDays: 730, emailMetadataDays: 30 },
    state: 'unset',
    approved: false,
    approvedAt: null,
    storedInD1: false
  });
  await assert.rejects(privacy.approveRetention({ confirmation: 'APPROVE_RETENTION_POLICY' }), { status: 409 });
  await privacy.proposeRetention({ contactsAndInquiriesDays: 120, appointmentsAfterEndDays: 180, consentEvidenceDays: 900, emailMetadataDays: 45 });
  await assert.rejects(privacy.approveRetention({ confirmation: 'wrong' }), { status: 400 });
  await privacy.approveRetention({ confirmation: 'APPROVE_RETENTION_POLICY' });

  await assert.rejects(privacy.requestDeletion({ owner: ownerB, sessionId: sessionB, contactId: contactA, requestKey: 'request-key-001' }), { status: 404 });
  const first = await privacy.requestDeletion({ owner: ownerA, sessionId: sessionA, contactId: contactA, requestKey: 'request-key-001' });
  assert.equal(first.status, 'requested');
  assert.equal((await privacy.requestDeletion({ owner: ownerA, sessionId: sessionA, contactId: contactA, requestKey: 'request-key-001' })).duplicate, true);
  assert.equal(await privacy.isSuppressed(contactA), true);
  assert.equal((await db.getEmailJob('queued-a-001')).status, 'cancelled');
  assert.equal((await db.getEmailJob('queued-linked-a-001')).status, 'cancelled');
  assert.equal((await db.getEmailJob('accepted-a-001')).status, 'accepted');
  const sheetAppends = [];
  const sheetsSync = createCrmSheetsService({ db, config: { appEnv: 'test', google: { configured: true, crmSheetsSyncEnabled: true } }, google: {
    sheets: {
      async values(range) { return [CRM_TABS[range.split('!')[0]] || []]; },
      async append(tab, values) { sheetAppends.push([tab, values[0]]); }
    }
  } });
  await sheetsSync.sync();
  assert.equal(sheetAppends.some(([tab, row]) => tab === 'Appointments' && row[0] === 'booking-a-linked'), false);
  assert.equal(sheetAppends.some(([tab, row]) => tab === 'Email Log' && row[0] === 'queued-linked-a-001'), false);
  assert.equal(await db.getSessionForOwner(sessionA, ownerA, clock), null);
  assert.notEqual(await db.getSession(sessionA), null); // held for explicit review; not deleted by the request itself.
  assert.equal(await db.appendTextTurn({ sessionId: sessionA, turnId: 'privacy-blocked-text', userText: 'must not persist', assistantText: 'must not persist',
    locale: 'en', usage: {}, meta: {}, now: clock, expiresAt: clock + 60_000 }), false);
  await db.appendGatewayTurn({ sessionId: sessionA, ownerHash: ownerA, locale: 'en', userText: 'must not persist', assistantText: 'must not persist',
    now: clock, expiresAt: clock + 60_000, deliveryId: null, lease: null });
  await db.appendMessage({ id: 'privacy-blocked-message', sessionId: sessionA, role: 'user', content: 'must not persist', createdAt: clock });
  await db.updateSessionSummary(sessionA, 'must not persist', clock);
  assert.deepEqual(await db.listMessages(sessionA), []);
  assert.equal((await db.getSession(sessionA)).summary, '');

  await d1.prepare("INSERT INTO live_session_leases(session_id,owner_hash,token_id,created_at,expires_at) VALUES(?,?,?,?,?)")
    .bind(sessionA, ownerA, 'token-a-001', clock, clock + 60_000).run();
  await assert.rejects(privacy.approveDeletion({ id: first.requestId, confirmation: 'DELETE' }), { status: 409 });
  await d1.prepare('DELETE FROM live_session_leases WHERE session_id=?').bind(sessionA).run();
  await d1.prepare("INSERT INTO crm_operations(id,owner_hash,request_key,action,details_hash,target_id,state,expires_at,created_at,inquiry_id,contact_id) VALUES('operation-a-held','a','held-key','booking','details-held','booking-a-001','held',?,?, 'inquiry-a-001',?)")
    .bind(clock + 60_000, clock, contactA).run();
  await assert.rejects(privacy.approveDeletion({ id: first.requestId, confirmation: 'DELETE' }), { status: 409 });
  await d1.prepare("DELETE FROM crm_operations WHERE id='operation-a-held'").run();
  await assert.rejects(privacy.approveDeletion({ id: first.requestId, confirmation: 'delete' }), { status: 400 });
  let approved = await privacy.approveDeletion({ id: first.requestId, confirmation: 'DELETE' });
  assert.equal(approved.request.status, 'approved');
  const task = (target) => approved.tasks.find((item) => item.target === target);
  assert.equal(task('resend_retention').status, 'manual_required');
  assert.equal(task('admin_inbox').status, 'manual_required');

  const disabled = createPrivacyErasureService({ db, config: { ...config, privacyDeletionEnabled: false }, google, crmSheets, clock: () => clock });
  await assert.rejects(disabled.processCase(first.requestId), { status: 403 });
  const diagnostic = task('diagnostic_logs');
  await d1.prepare("UPDATE privacy_deletion_tasks SET status='running',updated_at=? WHERE id=?").bind(clock - 16 * 60_000, diagnostic.id).run();
  await d1.prepare("INSERT INTO crm_operations(id,owner_hash,request_key,action,details_hash,target_id,state,expires_at,created_at,inquiry_id,contact_id) VALUES('operation-a-held-late','a','held-late-key','booking','details-held-late','booking-a-001','held',?,?, 'inquiry-a-001',?)")
    .bind(clock + 60_000, clock, contactA).run();
  clock += 1;
  let result = await privacy.processCase(first.requestId);
  assert.equal(result.request.status, 'partial');
  assert.equal(result.tasks.find((item) => item.id === diagnostic.id).outcome_code, 'SESSION_DIAGNOSTICS_REMOVED');
  assert.equal(result.tasks.find((item) => item.target === 'd1_records').outcome_code, 'ACTIVE_CALENDAR_OPERATION');
  assert.equal(result.tasks.find((item) => item.target === 'google_calendar').outcome_code, 'CALENDAR_DELETE_UNVERIFIED');
  assert.deepEqual(externalActions, [['calendar-delete', 'event-a-001', 'none']]);
  assert.equal(eventMap.size, 2);
  assert.equal(sheetDeletes.length, 5);
  assert.ok(sheetDeletes.some(([tab, ids]) => tab === 'Contacts' && ids.includes(contactA)));
  assert.ok(sheetDeletes.some(([tab, ids]) => tab === 'Appointments' && ids.includes('booking-a-linked')));
  await d1.prepare("DELETE FROM crm_operations WHERE id='operation-a-held-late'").run();
  retainCalendarEvents = false;
  result = await privacy.processCase(first.requestId);
  assert.equal(eventMap.size, 0);
  assert.deepEqual(externalActions, [
    ['calendar-delete', 'event-a-001', 'none'],
    ['calendar-delete', 'event-a-001', 'none'],
    ['calendar-delete', 'event-a-linked', 'none']
  ]);

  assert.equal(await db.getContact(contactA), undefined);
  assert.equal(await db.getContact(contactB).then((row) => row.full_name), 'Synthetic B');
  assert.equal(await db.getSession(sessionA), null);
  assert.notEqual(await db.getSession(sessionA2), null);
  assert.notEqual(await db.getSession(sessionB), null);
  assert.equal(await db.getInquiry('inquiry-a-001'), undefined);
  assert.notEqual(await db.getInquiry('inquiry-b-001'), null);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM bookings WHERE id='booking-a-001'").first().total, 0);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM crm_operations WHERE id='operation-a-001'").first().total, 0);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM crm_operations WHERE id='operation-b-001'").first().total, 1);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM email_webhook_events WHERE email_id='msg-a-001'").first().total, 0);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM ops_events WHERE event='synthetic.session.a'").first().total, 0);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM ops_events WHERE event='synthetic.session.a2'").first().total, 1);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM action_ledger WHERE action_key='chat:session-visitor-a:message-001'").first().total, 0);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM action_ledger WHERE action_key='chat:session-visitor-a2:message-001'").first().total, 1);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM live_tokens WHERE id='token-a-001'").first().total, 0);
  assert.equal(d1.prepare("SELECT COUNT(*) AS total FROM spend_reservations WHERE id='reservation-a-001'").first().total, 0);
  assert.equal(await db.getEmailJob('accepted-a-001'), undefined);
  assert.equal(await privacy.isSuppressed(contactA), true);
  assert.equal(result.request.subject_linked, 0);
  assert.equal(JSON.stringify(result).includes('a@example.invalid'), false);
  assert.equal(JSON.stringify(result).includes('Synthetic A'), false);

  result = await privacy.recordManualOutcome({ caseId: first.requestId, taskId: task('resend_retention').id, outcome: 'not_recallable', confirmation: 'VERIFIED' });
  assert.equal(d1.prepare('SELECT payload_json FROM privacy_deletion_tasks WHERE id=?').bind(task('resend_retention').id).first().payload_json, '{}');
  result = await privacy.recordManualOutcome({ caseId: first.requestId, taskId: task('admin_inbox').id, outcome: 'deletion_verified', confirmation: 'VERIFIED' });
  assert.equal(result.tasks.find((item) => item.target === 'resend_retention').status, 'retained_external');
  assert.equal(result.tasks.find((item) => item.target === 'admin_inbox').status, 'verified');
  assert.equal((await privacy.processCase(first.requestId)).request.status, 'partial');
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(), []);
});
