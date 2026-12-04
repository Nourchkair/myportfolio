# Phase 2.9 — v1.5 privacy and consent review candidate

**Status:** prepared for Canadian legal and French-language review. Publication is not approved or scheduled. Effective date remains **“upon publication — date to be set when publication is approved.”** No production deployment, managed D1 migration, provider/account change, deletion run, or feature activation is part of this change.

## Candidate decisions and changes

- Privacy Policy and Terms are revised in English and French, retaining the existing legal-page layout, language switch, controller identity (Nour Chkair, Ottawa, Ontario), and privacy contact (`nourchkair@gmail.com`). The version label is 1.5; `2026-12-04-v1.5` is a consent identifier, not a publication or effective date.
- The policy now distinguishes requested contact fields from AI conversation data. The first-party inquiry form asks for name, email, optional organization, category, message/reason, language, and separate `store`, `contact`, `transactional_email`, and `followup` choices. It does not ask for phone, role, budget, timeline, or requested service. Appointment time/timezone/status and Calendar/Meet identifiers are conditional appointment data.
- Blanket bans on personal information are removed. Ordinary requested contact details may be supplied through the dedicated first-party form; sensitive, confidential, financial, health, authentication and unauthorized third-party details should not be placed in AI chat. Service credentials, owner bearer credentials, appointment recovery codes, and protected confirmation tokens are not put into model context by the application; user-entered secrets in ordinary chat are not promised to be automatically filtered.
- Text/voice processing by Gemini and paid-service disclosures are retained, including the no-zero-retention qualification and no retroactive paid-tier claim. Nupa does not ask for passwords/access keys/recovery codes in chat. Recovery and protected appointment actions remain in first-party controls.
- Appointment language separates a request/selected slot from first-party confirmation and explains pending/uncertain Calendar outcomes. Resend is the sole transactional email provider; provider acceptance is not inbox delivery or proof of an appointment. No marketing email or unsolicited follow-up is sent. Separate optional transactional-email and follow-up scopes remain distinct.
- The request process explains proportionate identity/ownership checks, access/correction/deletion/withdrawal, applicable 30-day access/correction response periods, regulator complaint routes, and deletion verification across D1, Sheets, Calendar, Resend and administrator inbox copies. It does not promise recall of delivered email or provider erasure.
- Canadian incident language and the internal runbook address PIPEDA real-risk-of-significant-harm reporting/notice and breach records, Québec serious-injury notice and incident-register duties, and escalation for other applicable Canadian laws.

## Consent and enforcement

- Browser and Worker consent identifiers are both `2026-12-04-v1.5`. Existing v1.4 or incomplete consent is stale for guarded operations.
- The UI requires two affirmative, separate choices: (1) confirm age 18+; (2) accept the Terms and acknowledge the Privacy Policy. The action remains disabled until both are selected. Microphone consent remains separate. Inquiry storage/response and optional email/follow-up scopes remain separate.
- Worker validation requires `age18`, `termsAccepted`, `privacyAccepted`, matching v1.5 Terms/Privacy versions, and a timestamp. Missing, stale, or partial acceptance is rejected for new and existing guarded sessions.
- This is source code only. No consent was collected from visitors, no production Worker was deployed, and the remote runtime has not been changed or re-verified as part of this review.

## Retention targets vs. current cleanup

| Data | Approved v1.5 target | Current implementation status |
| --- | ---: | --- |
| Contacts and inquiries | 365 days from last meaningful interaction or resolution | Target is in source defaults; no age-based CRM deletion job or D1/Sheets deletion job is implemented. Not written to managed production D1. |
| Appointments | 365 days after completion or cancellation | Target is in source defaults; no age-based D1/Sheets/Calendar deletion job is implemented. |
| Consent evidence | 730 days from capture or latest scope change | Target is in source defaults; no age-based deletion job is implemented. |
| Email metadata | 30 days | Target is in source defaults. Existing cleanup removes email jobs only when not queued/sending and webhook events after 30 days. Resend states 30-day provider retention, subject to plan/settings. |
| Conversations/messages | 7 days after last activity | Existing scheduled cleanup; it can lag if the Worker schedule does not run. |
| Operational/error events | Up to 30 days | Existing scheduled cleanup; provider/infrastructure logs follow provider terms. |
| Recovery code/capability | 10-minute code, at most five attempts; 15-minute capability | Existing controls preserved. Expired code material is cleared; challenge metadata is later cleaned. |

The source `RETENTION_DEFAULTS` values are surfaced as review defaults in the private admin UI. If no D1 schedule is present, the API still reports the D1 policy as unset; merely loading defaults does not write/approve them in D1, create an age-deletion job, or enable request processing. Saving a proposal, approving a D1 policy, and enabling request-based deletion remain distinct events. No source change enables deletion or changes managed D1.

Current cleanup evidence: `ai-nour/src/db/index.js` runs session cleanup; eligible non-queued/non-sending email jobs, webhook events and `ops_events` use 30-day cutoffs. There is no scheduled cleanup path for contacts, inquiries, bookings or consent evidence. Appointment recovery expiry remains in `ai-nour/src/services/appointment-recovery.js` and cleanup in `ai-nour/src/db/index.js`.

## Review and release gates

1. Canadian privacy counsel reviews the English/Canadian legal basis, statutory timelines, incident language, retention periods, deletion limitations, and consumer/contract wording.
2. A qualified French-language legal reviewer reviews the French policy and terms for equivalent meaning and Québec terminology.
3. Reviewers approve or revise v1.5 text and the consent design. Only after separate publication approval is an actual effective/publication date inserted.
4. Validate the built pages, accessibility/language switching, frontend consent, Worker rejection of stale/incomplete consent, Worker regression suite, and portfolio/browser suites.
5. Any production consent rollout or feature activation requires separate authorization. Do not deploy, activate CRM/Calendar/email capabilities, apply managed migrations, enable deletion, or alter external accounts under this candidate.

## Validation record

Fill this section with actual command output before committing. Do not claim a suite passed unless it was run from this candidate.

| Check | Result |
| --- | --- |
| `npm run build` then `npm run validate:legal` | Passed; legal validator 88/88 |
| Worker unit tests (`cd ai-nour && npm test`) | Passed; 219 tests, 0 failures |
| Consent integration test | Passed; 12/12 against a local Wrangler Worker and local-only D1. Output was directed to a temporary file; no managed D1/provider was contacted. |
| Portfolio regression (`npm test`) | Passed; 296/296 checks |
| Legal/browser accessibility checks | Legal source/build checks passed. Interactive browser/accessibility regression was not run: Aside’s browser profile was disconnected and Playwright is unavailable in this environment. No browser tooling was installed. |
| `git diff --check` | Passed |
