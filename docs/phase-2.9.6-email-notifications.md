# Phase 2.9.6 — Transactional email, notifications, and appointment recovery

**Status: implemented and locally validated; not enabled for production.** On 7 December 2026, a read-only Resend dashboard review showed the sending domain verified and a webhook configured with six event types. A controlled real email reached the owner's Gmail inbox; Resend showed successful `email.sent` and `email.delivered` webhook deliveries, and the delivered event received HTTP 200 with `ok: true` and `applied: true`. This validates the direct Resend send/webhook path, not the application's queued-notification path. Cloudflare's runtime secret list shows `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET` present, but their values and validity are unverified. The live send gate is `false`; production activation variables were not listed. A read-only aggregate query found no production email jobs. The selected test-first rollout is blocked because the available admin process endpoint can process up to 10 queued jobs and requires the private admin bearer; no isolated one-job enqueue/process path is available from this workspace. Do not enable scheduled sending until that test path is safely provided.

## Overview

- Fixed English and French visitor templates cover inquiry acknowledgement, appointment confirmation, reschedule, cancellation, reminders, and recovery verification. Templates escape visitor content; owner emails contain only a record reference and point to the private admin dashboard.
- Resend is the sole visitor-mail provider. A confirmed appointment receives one Resend email with one RFC 5545 `.ics` attachment. Google Calendar attendee notifications remain disabled (`CALENDAR_INVITES_ENABLED=false`); there is no parallel Google invitation.
- Email jobs distinguish `queued`, `sending`, `accepted`, `delivered`, `bounced`, `complained`, `failed`, `dead_letter`, `cancelled`, and `uncertain`. Provider 2xx is **accepted**, not delivered. A timeout, 408/5xx, or stale `sending` job is `uncertain` and is never automatically retried. Only a known 429 receives bounded backoff; the admin may retry a known `failed`/`dead_letter` job in non-production.
- Owner notifications go only to `EMAIL_INTERNAL_TO` (or the legacy `ADMIN_EMAIL` fallback). Aggregate activity summaries are fixed-format, aggregate-only, and not automatically activated.
- Appointment recovery is a separate default-off capability. It verifies the appointment reference and submitted address against the existing booking, sends only to the stored address, and grants a short-lived capability scoped to that appointment. It never changes the appointment without a separate review and explicit confirmation.

## Architecture and safety rules

### Email and invitations

1. A confirmed operation can enqueue a deduplicated job only after Calendar verification and the existing consent, owner, and feature checks. Pending or uncertain Calendar operations do not get visitor confirmations.
2. `approvedMessage()` rechecks the current record/revision, explicit transactional-email consent, preferences, the contact's own email address, and feature gates immediately before delivery. Visitor email has no recipient allowlist. Inquiry messages do not copy submitted inquiry text into email.
3. Resend's idempotency key is the local dedupe key. Only known quota/rate-limit 429 responses retry; their attempt count and exponential backoff are bounded. An uncertain outcome is not blindly resent, even if that means the owner must reconcile it manually.
4. Signed Svix webhooks are verified against the raw request body, timestamp window, and signature; duplicate event IDs are ignored. Webhook events refine provider status but do not turn provider acceptance into a delivery claim.
5. Calendar attachments retain one UID per appointment and advance `SEQUENCE` with the booking revision. They use UTC start/end instants and include the appointment timezone label. Cancellation uses `METHOD:CANCEL` and `STATUS:CANCELLED` with the same UID and a higher sequence.

**Invitation limitations:** Google attendee invites are intentionally off. Calendar applications may differ in how they display or import an attached `.ics`; this flow does not synchronize RSVP responses back to Nupa and is not a substitute for an attendee-managed Calendar event. A valid Calendar operation is still required before the email is queued.

### Recovery

- Public responses are generic for matched and unmatched appointments. Challenges expire after 10 minutes, allow at most five verification attempts, and are invalidated when a newer challenge is issued for the same appointment. Request and verification endpoints have global, client, and appointment-scoped rate limits.
- The six-digit code is generated with a cryptographically secure random source. D1 holds a keyed verifier and an authenticated encrypted copy only while delivery might need a known-safe retry. The plaintext is never stored in the job body. The encrypted copy is cleared after provider acceptance, successful use, attempt lockout, or expiry.
- Recovery additionally requires non-production, CRM writes, email sending, the new `receptionist_appointment_recovery_enabled` flag, transactional-email and change flags, self-service policy, and current `store`, `contact`, and `transactional_email` consent. These gates are checked again during queued delivery and verification.
- Successful verification creates a random bearer capability whose hash is stored in D1. The capability expires after 15 minutes, is held only in the visitor UI's memory, and authorizes reads/actions for one appointment only. Every capability use rechecks the current consent scopes, so withdrawal immediately blocks access. Appointment changes still require a new server preview, current revision check, and explicit confirmation. There is no access to the visitor's other appointments or inquiry.

### Admin surface

The private admin dashboard shows fixed synthetic EN/FR previews, minimized email lifecycle metadata, retry controls for known failures, and aggregate recovery statistics. It does not show recipient addresses, message bodies, recovery codes, or capabilities. Retries and email processing are not exposed in production by these routes.

## Configuration and activation gates

All production activation remains blocked. Current Wrangler configurations keep email sending, CRM writes, Google Calendar attendee invites, and receptionist feature flags off. Production `APP_ENV` also forces `email.sendEnabled` false and recovery issuance refuses production.

| Setting | Purpose / requirement |
| --- | --- |
| `EMAIL_PROVIDER=resend` | Only Resend is approved by the current fixed-template path. |
| `EMAIL_SEND_ENABLED=false` | Must remain false until the owner approves verified-domain setup and a controlled test send. Production config also hard-disables sending. |
| `RESEND_API_KEY` | Secret-store value. If approved, create a **sending-access-only**, domain-restricted key. Never commit it. |
| `RESEND_FROM` | Sender at the verified sending domain, e.g. `Nupa <appointments@mail.nourchkair.com>`; owner approval required. |
| `EMAIL_INTERNAL_TO` | `nourchkair@gmail.com`; fixed administrator recipient, never selected from visitor input. |
| `RESEND_WEBHOOK_SECRET` | Secret-store Svix signing secret for the configured Resend webhook. Never commit it. |
| `EMAIL_MAX_ATTEMPTS`, `EMAIL_RETRY_BASE_SECONDS` | Bounded attempts and retry base. 429 backoff is exponential and capped at six hours. |
| `APPOINTMENT_RECOVERY_SECRET` | Secret-store key material of at least 32 characters (recommend a random 32-byte value); required to hash/encrypt codes. Never commit it. |
| Admin flags | All default off. Recovery also requires transactional emails, appointment changes, and the existing self-service policy. |
| `ENABLE_CRM_WRITES`, `CALENDAR_INVITES_ENABLED` | CRM writes and Google attendee invitations remain off. The latter must stay false to preserve the single Resend invitation channel. |

The owner reports that the Resend account/domain, sending API key, webhook secret, and six email-event subscriptions are set. The controlled test to `nourchkair@gmail.com` is complete: inbox delivery was confirmed, and both `email.sent` and `email.delivered` webhook events succeeded; the Worker acknowledged the delivered event with HTTP 200. This was sent directly through Resend, not through the application's queued-email pipeline. Do not expose either secret in chat, source control, shell history, or screenshots. DNS values must come from Resend's current domain Records view; the prior `email-recommendation.md` contains historical examples and is not authority for a DNS change.

## Resend reference and cost snapshot

Official pages were checked **3 December 2026**. Pricing can change; reconfirm before any owner approval.

| Transactional plan | Price | Included volume | Notes |
| --- | ---: | ---: | --- |
| Free | $0/month | 3,000/month; 100/day | Free daily cap; no overage. |
| Pro | Starts at $20/month | 50,000/month | Pricing page currently lists $0.90 per 1,000 over included volume. A $35 tier lists 100,000/month. |

The documented default API rate limit is 10 requests/second per team. Resend idempotency keys expire after 24 hours and are limited to 256 characters; this implementation's keys are short and unique per job. The send API documents a 40 MB maximum per email including Base64-encoded attachments; the generated calendar invite is small. Resend Free also lists one webhook endpoint and 30-day email data retention.

Sources:

- [Resend pricing](https://resend.com/pricing)
- [Account quotas and limits](https://resend.com/docs/knowledge-base/account-quotas-and-limits)
- [Send Email API: attachments and `Idempotency-Key`](https://resend.com/docs/api-reference/emails/send-email)
- [Idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys.md)
- [API key management](https://resend.com/docs/dashboard/api-keys/introduction)
- [Manage domains](https://resend.com/docs/dashboard/domains/manage-domains)
- [Webhooks and signature verification](https://resend.com/docs/webhooks/introduction)

## Retention and privacy

- Recovery code ciphertext is cleared after acceptance/use/lockout/expiry. Expired capabilities are removed by scheduled cleanup; expired challenge rows are removed after 30 days. Challenge rows contain an appointment reference and non-reversible verifier, not the submitted address or plaintext code.
- Existing email jobs and webhook event rows are subject to the existing 30-day cleanup. The private admin API returns minimized fields; no email address or body is exposed there.
- The appointment and consent records continue to follow the existing receptionist privacy/retention controls. Their retention is not extended by recovery.
- Admin privacy inventory/retention preview now counts recovery records. Preview remains non-destructive; no managed data was read or altered for this work.

## Validation performed

- Synthetic `node:sqlite` fixtures apply the complete migration sequence, including `0014_email_recovery_reliability.sql`; no managed D1 migration was run.
- Tests cover bilingual fixed templates, escaping, UTC/timezone/UID/sequence/cancellation iCalendar data, mocked Resend attachments and webhooks (including a delivery webhook arriving before the send response), duplicate webhooks, 429 backoff, uncertain/no-retry behavior, recovery enumeration resistance, stored-recipient delivery, code hashing/encryption/cleanup, attempt bounds, one-use/expiry, consent revocation, appointment scoping, explicit change confirmation, admin previews, and aggregate-only summaries.
- `npm test`, UI/knowledge builds, and Wrangler `--dry-run` are the local checks for this phase. No real email, Calendar write, DNS/account/credential change, purchase, deployment, or remote migration was performed.

## Owner decisions before any activation

1. Before enabling automated Worker email, validate the deployed Worker sender/queue path with a separately controlled test; a direct Resend API send does not exercise it.
2. Confirm the fixed internal recipient `nourchkair@gmail.com` and sender `Nupa <appointments@mail.nourchkair.com>` remain correct.
3. Approve the consent wording, recovery UX, and retention period for recovery attempt metadata.
4. Separately review the production safety model, operational monitoring/reconciliation, abuse limits, and email deliverability before considering any production flags. None of those switches should be enabled by this Phase 2.9.6 implementation.

**Phase boundary:** this document completes Phase 2.9.6 only. Do not begin Phase 2.9.7 under this handoff.
