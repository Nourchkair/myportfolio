# Phase 2.9.3 — Google OAuth and Calendar scheduling

**Status (3 December 2026):** local implementation and synthetic validation; not activated. No Google settings were changed, no real Calendar events or emails were created/sent, no managed D1 credentials were used, and nothing was deployed. This is the review handoff before Phase 2.9.4.

**OAuth follow-up:** In a later Google Console session, only `gmail.send` and `gmail.compose` were removed from Data Access and their absence was confirmed after reload. Gmail API enablement, all non-Gmail scopes, OAuth clients, redirects, publishing status, and credentials were left unchanged. The production project decision is `ai-nour`; do not create/switch to `ai-nour-prod`. Resend is the only transactional-email provider. The previously issued OAuth grant/token may still retain old Gmail scopes until replaced or revoked and rechecked.

**Decision update (7 December 2026):** The owner directed removal of both unused `documents.readonly` and `calendar.calendarlist.readonly` from the source OAuth request. The source now requests four scopes: `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, and `drive.file`. Google Cloud Data Access was updated and reloaded to verify it matches; existing grants remain unverified and were not changed. A production-only callback, PKCE/state validation, encrypted one-time handoff, local CLI scripts, and migration `0017` have been implemented and locally tested, but are not deployed. The OAuth brand is Nupa, separate Operations/Admin clients were created, and the exact Operations callback URI was registered. No publishing, verification submission, replacement credential installation, or reauthorization occurred. The new client secrets appeared in the Console tool transcript unexpectedly; the owner reports both have been rotated. Do not use exposed values; replacement credentials remain to be installed through the approved secret workflow.

## OAuth audit and permissions

The last successful read-only Google Cloud Console audit, recorded 27 November 2026, found the OAuth app **External / Testing** with one test user. At that time, the development client had only local redirect URIs and no production callback existed. Since then, a protected callback has been implemented in source but remains undeployed; no production URI is registered in Console. No Console action was taken in this phase. The old audit's token check recorded a working refresh token with about 6.55 days remaining; local `.dev.vars` files and credentials are absent here, so its current validity/durability cannot be verified and it may have expired around 3 December.

The repository's prior runtime status artifact (`ai-nour/results/google-status.json`) listed `calendar.events`, the broader `calendar.readonly`, `spreadsheets`, `drive.file`, and `gmail.compose`. It is historical evidence, not a fresh Console audit or proof of current token validity. In particular, it does not show the `calendar.events.freebusy` scope now required by this implementation. Calendar scheduling therefore fails closed until a deliberately reauthorized token grants both required Calendar scopes. Sheets and `drive.file` support separate existing integrations. Gmail permissions are not needed for receptionist scheduling. Nupa checks busy intervals with the FreeBusy API for the comma-separated `GOOGLE_CALENDAR_AVAILABILITY_IDS`; appointment events are still written to the separate `GOOGLE_CALENDAR_ID`. It does not list events or discover calendars dynamically, nor return event titles, attendees, descriptions, or calendar metadata. Neither `documents.readonly` nor `calendar.calendarlist.readonly` is requested by source; Google Cloud Data Access was updated and verified to match.

The Worker now single-flights refresh requests, renews before expiry, retries one provider 401, rejects invalid refresh metadata, and reports stable fail-closed errors for revoked (`invalid_grant`), invalid-client, network, and rotated-refresh-token cases. The admin status view shows the configured OAuth mode, granted scope names, required Calendar scopes, and a privacy-minimized FreeBusy health result. The configured mode is a local setting, not proof of the Console's publishing state.

The scopes used by the runtime for Calendar are:

- `https://www.googleapis.com/auth/calendar.events` for deterministic create/update/cancel and event lookup.
- `https://www.googleapis.com/auth/calendar.events.freebusy` for availability.

The source OAuth request no longer includes `documents.readonly` or `calendar.calendarlist.readonly`. The `calendar.events.freebusy` scope supplies busy-time ranges for each explicitly configured availability calendar. No additional scopes should be requested.

### Google Console actions requiring Nour

1. Keep project `ai-nour`; create separate production Operations and Admin OAuth clients, distinct from the existing development client.
2. Google Cloud Data Access now matches the current four-scope source request, with `documents.readonly` and `calendar.calendarlist.readonly` removed and verified; Gmail scopes remain removed and must not be added.
3. The protected callback and state/PKCE safeguards are implemented and locally tested. Register the exact production Operations redirect only with the approved Operations client and as part of a release-approved deployment; the callback is not yet live.
4. Complete the Nupa brand review and prepare the sensitive-scope evidence for the approved Sheets, Calendar, and Drive uses. Do not submit verification or publish until the remaining release gates pass.
5. Reauthorize with exactly the approved scopes after verification/publishing and callback deployment. Keep credentials out of source, the browser, and this report; use the protected local handoff and install only through the approved secret store.
6. Keep the Admin client identity-only and private. Do not add a production Admin redirect unless a private production hostname and callback are approved.

## Scheduling and lifecycle implementation

- Default policy remains 20-minute meetings, Monday–Friday, 09:00–17:00 `America/Toronto`, 24-hour notice, 15-minute buffer, 14-day horizon, and Meet.
- Availability converts local wall-clock candidates to UTC explicitly, skips spring-forward gaps, distinguishes fall-back repeated times by offset, subtracts Calendar FreeBusy and D1 reservations/buffers, and returns only available slots. It does not return busy blocks or private Calendar fields.
- Booking requires the existing explicit confirmation token, owner/session binding, atomic D1 reservation, a final FreeBusy recheck, and then a deterministic Calendar event ID derived from the operation. Events contain no attendees, and Calendar updates use `sendUpdates=none`.
- Default config and both Wrangler environments keep Calendar attendee invitations disabled. The adapter rejects attendee or `sendUpdates=all` requests unless a separate explicit opt-in is provided; the receptionist path never supplies it. Production Calendar/CRM writes and Resend delivery remain disabled.
- Reschedule and cancellation retain Phase 2.9.2 ownership, revision, idempotency, and reservation protections. Calendar and D1 cannot commit atomically. Final FreeBusy checks reduce but cannot eliminate races with external Calendar writers; uncertain provider outcomes retain their interval locks.
- A limitation remains for rescheduling near the old slot: FreeBusy does not identify the booking's own event, so a move overlapping the old event plus buffer may be rejected conservatively.

## Meet and operator reconciliation

Migration `ai-nour/migrations/0012_calendar_reconciliation.sql` adds event/timezone/Meet identifiers and bounded reconciliation metadata to the existing operation ledger. The admin API lists uncertain operations with minimal metadata, permits a bounded operator verification/retry only outside production with the CRM-write gate enabled, and writes an audit entry. Reconciliation locates a deterministic event ID, checks expected status/time, retries only with the same event/conference identifiers, and commits D1 state/notifications only after provider state is verified. A definitive not-found result can safely retry a booking create with the same ID. Unavailable or conflicting results remain pending; the reservation is not released. Meet checks are limited to three reads per attempt and 20 operator attempts per operation.

This is not distributed exactly-once delivery: Google Calendar and D1 cannot share a transaction, and a Calendar change can occur after verification or between the final FreeBusy check and write. Deterministic IDs and idempotent notification keys prevent many duplicate effects but cannot fence independent Calendar writers. Production reconciliation remains disabled pending review and a managed-D1 migration/rollback plan.

## Invitation decision for Phase 2.9.6 review

| Option | Advantages | Risks / controls |
| --- | --- | --- |
| Google Calendar attendee invitation | Google owns RSVP and event-update semantics; no separate `.ics` generation. | Adding a visitor as an attendee triggers Google email and discloses the address to Calendar; `sendUpdates=all` on create/reschedule/cancel can produce unwanted or duplicate notifications. Private descriptions/attendee lists must never be copied. |
| Resend email with an iCalendar attachment | One controlled transactional-email channel, explicit idempotency/outbox and content review; can keep the event attendee-free. | Must implement and test RFC 5545 time zones, stable UID, sequence increments, reschedule/cancel methods, attachment safety and inbox-client behavior. A Resend retry or a second invite channel can duplicate notices. |

**Current choice:** neither visitor invite channel is enabled. Calendar events remain attendee-free with `sendUpdates=none`; the current email path is disabled. Phase 2.9.6 should choose exactly one invitation source, define consent and update/cancel semantics, and test deduplication before any real email or invitation is enabled. A minimal visitor notice with the Meet link is also a user-facing email decision, not authorization to send.

## Lost browser credential proposal (not implemented)

Keep the current owner-token + appointment-revision path as the normal self-service route. For recovery, possession of the appointment email address alone is not authorization. Proposed flow:

1. Accept an opaque appointment reference and the original appointment email; return the same generic response whether or not either matches, with uniform timing and rate limits.
2. Send a single-use random verification code/link only to the email already stored on the appointment. Never disclose appointment details before verification.
3. Store only a keyed/hash verifier, challenge ID, appointment/contact binding, requested action, expiry (about 10 minutes), attempt count, and consumed timestamp. Enforce per-IP, per-appointment, and global limits; cap guesses (for example, five); consume atomically.
4. On success, issue a short-lived, one-appointment, one-action capability bound to the current revision—not a replacement account-wide owner token. Require explicit confirmation and the same Calendar/D1 conflict and reconciliation protections.
5. Audit only challenge outcome and opaque IDs, not codes, full email, or appointment details. Expired/used challenges cannot be replayed; recovery never changes the stored appointment email.

This requires Phase 2.9.6 email coordination, a reviewed abuse/rate-limit design, explicit retention rules, and synthetic security tests. It is intentionally not included in migration 0012 or exposed as an API.

## Validation and remaining gates

Synthetic tests cover token expiry/single-flight refresh, revoked authorization and scope checks; malformed/incomplete FreeBusy; private-data projection; buffers and external conflicts; concurrent reservations; DST gap/fold; ambiguous create/update/cancel; deterministic retries; delayed Meet; duplicate submissions; ownership/revision checks; and operator reconciliation.

Validation completed locally: Worker tests **173/173**; root build and validation **296/296**; legal validation **81/81**; syntax checks and `git diff --check` passed. Wrangler applied all 12 migrations, including `0012`, to a fresh isolated local D1 persistence directory; no managed database was accessed. Aside browser QA found no horizontal overflow on the portfolio (1440×900, 390×844, 320×640), legal pages (desktop/mobile, English/French toggle), or synthetic reconciliation admin UI (1440px and 390px); the synthetic admin control returned the expected pending/calendar-unavailable state.

Still unverified or awaiting approval:

- Current production refresh-token validity and durable-token behavior; no local credential file is present.
- A fresh Google Console view after 27 November; no account settings were changed.
- Managed D1 parity, migration/rollback, and production reconciliation; only an isolated local Wrangler migration check is in scope.
- Real visitor confirmation UX, real mailbox delivery, calendar invite UX, and real-device browser/microphone acceptance.
- Google brand/scope verification, publishing out of Testing, production OAuth callback, and secret installation.
- Public CRM/Calendar writes and Resend sending; both remain gated off.

Do not start Phase 2.9.4 until this review is accepted.
