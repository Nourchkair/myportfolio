# Phase 2.9.2 — receptionist foundations

Review branch: `phase2/phase-2.9-secure-data-foundations`, based on `origin/main` at `2ea073b9f6be9d660db4438045752e09d6a53b73`. No merge from the older implementation branch. No deployment or remote database migration.

## Baseline and design

- The previous booking path split lookup and insertion; its unique index protected identical reserved slots only. Rescheduling touched Calendar first, and reconciliation could repeat an ambiguous create. The booking path could also proceed with an incomplete FreeBusy response.
- Migration `0011_receptionist.sql` adds hashed confirmation records, a durable owner/request-key ledger that doubles as an interval lock, booking revisions and buffer, and a versioned notification outbox policy. No records are deleted or silently reconsented. Review and resolve any historical overlapping or stranded `reserved`/`calendar_pending` records before enabling scheduling; they are handled conservatively as busy.
- D1 consumes a confirmation and conditionally claims an operation in one batch. A conflicting cross-owner interval or another pending operation on the same appointment cannot win. A hold expires after two minutes **only before** a provider write starts. A reschedule keeps both old and new intervals protected until the outcome is known. Successful finalization commits the booking revision, operation outcome and notifications together.
- Missing, partial, malformed and failed Calendar availability is unavailable, not free time. Google and D1 cannot share a transaction; an outside Calendar writer could still race FreeBusy. A deterministic event ID helps operator investigation. An uncertain provider write or incomplete Meet response stays pending and sends no visitor confirmation; there is no automatic retry or public reconcile. A transient Meet provisioning delay can therefore require manual reconciliation. Rescheduling too near the previous slot can fail conservatively because FreeBusy cannot distinguish the booking's own event from other events.
- The private **CRM** tab configures schedule, Meet, self-service, immediate event notices and a daily count-only UTC digest. Defaults are 20 minutes, weekdays 09:00–17:00 Toronto, 24 hours' notice, 15 minutes' buffer and 14 days' horizon. Delivery is Resend-only for the receptionist. The administrator inbox is a single operator-approved address configured outside the dashboard (`EMAIL_INTERNAL_TO`); neither dashboard settings, chat nor callers can redirect notices. No Calendar attendees or Google-generated invitations are added.

## Local action contract

1. Use the existing owner bearer token and current terms/age-eligible session. Submit `{ sessionId, action, requestKey, details }` to `POST /api/crm/confirmations`. Present the normalized preview and, for changes, the appointment and its revision.
2. Only after an explicit user action, send the same input plus `confirmationToken` to `POST /api/crm/actions`. The model/voice tool registry has no access to either endpoint. Keep the token out of transcripts, logs, URLs and persistent client storage. The API token is single-use and expires in two minutes; it is not by itself proof of a human click. The first-party confirmation surface is not enabled in this phase.
3. Use `POST /api/crm/actions/status` with `{ sessionId, requestKey }` after ambiguous HTTP responses. An operation key is owner-scoped and may not be reused for different details or actions. A response of `pending` is **not** confirmation.

Self-service uses the original owner credential and appointment revision. No mailbox recovery or authority transfer is available; lost owner credentials require an operator-reviewed process. The operator-approved visitor-address allowlist described in this phase was a historical restriction; it is superseded by the public transactional-email flow, which uses the visitor's submitted contact address only after explicit transactional-email consent and current delivery checks. No optional follow-up is sent. The production action/write gates remain hard-disabled even if preferences change.

## Consent, erasure and retention

Capture storage, contact, transactional email and follow-up as four explicit choices. Owner-scoped withdrawal cancels pending visitor jobs and is checked again at send time, along with the approved recipient, template, appointment revision and reminder deadline. Delivery already handed to the provider cannot be recalled. Older generic `email` grants and older serialized queue content are ineligible. Internal notices contain no visitor text, contact details, calendar links or record identifiers.

Retention settings are proposed and **not enforced**; no new CRM deletion schedule has been approved. Before enabling production, authorize a deletion workflow separate from consent withdrawal:

| Store | Proposed erasure and retention behavior |
| --- | --- |
| D1 | Verify ownership or a documented administrator review; stop queued work and prevent export. Track deletion across systems with minimal identifiers. After provider disposition, erase contact, inquiry, consent and bookings plus dependent email/webhook rows; expire token and operation-link metadata on separately approved schedules. Audit only outcome and date, not PII. |
| Sheets | Disable new exports during deletion; remove matching IDs from all mirror tabs and verify absence. Exclude deleted IDs on any subsequent reconciliation and include document revisions/backups in the retention review. |
| Calendar | Locate the deterministic or captured event ID; resolve any uncertain operation before releasing a live interval. Delete/redact the event per approved policy; verify provider state, including Meet retention limitations. |
| Email | Cancel unsent jobs, then erase D1 queue and delivery metadata as permitted. Process Resend retention/deletion and operator inbox copies separately; already delivered visitor copies cannot be recalled. |

In any future deletion workflow, retries must be idempotent; a partial upstream failure remains visible to authorized operators and never marks erasure complete. Pilot only with synthetic data until those procedures and retention periods are approved.

## Validation and review gate

Use `cd ai-nour && npm run test:crm` for credential-free, in-memory SQLite migration and transaction tests with mocked Calendar and Resend. The former live CRM harnesses use the deprecated mutation contract and are not validation for this phase. The test suite covers replay, expiry, ownership, overlap/buffer races, FreeBusy failure, ambiguous create, appointment revision, throttling, withdrawal and reminder/send-time policy. The broader Worker suite covers offline text, Nupa identity, voice-wire/gateway, consent and budget controls; root `npm test` and `npm run validate:legal` cover portfolio build and legal checks. Full browser text/voice and real-device testing, managed D1 parity, verified visitor confirmation UX, operator reconciliation, and erasure automation remain activation gates. The work is submitted for review, not for public activation or to start Phase 2.9.3.
