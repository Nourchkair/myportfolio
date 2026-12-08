# Nupa v1.9 legal, provider, and release-readiness checkpoint

**Recorded:** 7 December 2026
**Status at the 7 December checkpoint: NOT READY for rollout.** The update below records the subsequent Worker release and limited email activation. This remains a readiness record, not legal advice or provider certification. The owner confirms Canadian privacy-counsel and qualified French review are complete and approved, and confirms Gemini billing/headroom and Cloudflare tier are good. These are owner attestations, not independently verified here.

## Release update — 8 December 2026 (earlier checkpoint)

- Cloudflare dashboard code for the active `ai-nour-production` Worker shows `CONSENT_VERSION = "2026-12-06-v1.9"` and enforces it against both terms and privacy versions. Active version `df16543c-695a-4fdd-8a98-2fbd5b7dea8a` receives 100% of traffic; its deployed-source ETag is `d1c57d304af8ba9f66b322328cbcb883dbcb6875ba338be2334354c7f4ec1406`. The published English/French policy pages also show v1.9 with the owner-selected 7 December effective date.
- Exactly one protected Worker-queue test job was sent through Resend to the configured owner inbox. It was provider-accepted, then marked **delivered** by the Resend webhook; the job has one attempt and `max_attempts=1`. The production queue contains only this delivered test record; no other queued jobs were present before activation.
- Scheduled email processing is enabled with `EMAIL_SEND_ENABLED=true`, production activation enabled, and the sole approved capability `transactional_email`. Reminders, activity summaries, recovery, owner notifications, CRM writes, and other capabilities remain gated.
- The temporary `EMAIL_QUEUE_TEST_TOKEN` secret was deleted, `EMAIL_QUEUE_TEST_ENABLED=false`, and the queue-test endpoint returns 403 without a token. Resend credentials remain stored as Worker secrets; values were not inspected.
- OAuth handoff remains disabled, multi-calendar availability remains disabled, and migration `0017_google_oauth_handoff.sql` remains pending. No OAuth publishing, reauthorization, or migration was performed or authorized by this release.

## Later release checkpoint — 8 December 2026

- At the owner's direction, production D1 migration `0017_google_oauth_handoff.sql` was applied. Wrangler now reports no pending migrations, and the handoff table is present. No access, CRM, email, Google-write, or OAuth-handoff gates were changed by the migration.
- Read-only verification confirms Worker `df16543c-695a-4fdd-8a98-2fbd5b7dea8a` remains active at 100% traffic and enforces consent `2026-12-06-v1.9` against the current Terms and Privacy versions. The callback dispatch is deployed but intentionally remains disabled; a no-parameter read-only request to `/oauth/google/callback` returns 405.
- The current production gates remain `BETA_ACCESS_REQUIRED=true`, `PUBLIC_ACCESS=false`, `PUBLIC_CONTACT_ENABLED=false`, and `ENABLE_CRM_WRITES=false`. D1 `google_writes_enabled=false`; receptionist inquiry, availability, booking, change, and transactional-email controls are absent and therefore default off. Voice remains enabled behind the private access gate.
- Read-only Google Cloud Console review reconfirmed External/Testing, the four approved Data Access scopes, and the exact Operations callback registration. Verification is not required while the app remains in Testing. The OAuth handoff and multi-calendar availability remain off; replacement Operations credentials are not installed, and the existing refresh token's validity/scopes are unknown.
- No public-access, contact, CRM, Calendar-write, booking, OAuth publishing, verification, or reauthorization gate has been opened. Public release remains blocked on secure credential installation, owner reauthorization, exact-scope and Calendar tests, and the remaining launch acceptance checks.

## Credential setup checkpoint — 8 December 2026 (later)

- The owner installed the rotated Operations client credentials in Worker Secrets. `ADMIN_TOKEN` was rotated and synchronized to the ignored local operator file with mode `0600`; the OAuth operator token and handoff encryption secret were also installed. No values were displayed or recorded.
- Worker `8594dd86-842e-4f70-89fa-025359bec191` is active at 100%; health and a read-only admin-auth check passed. The local OAuth CLI loads its private operator credentials.
- A read-only Google integration check returned `GOOGLE_AUTH_REQUIRED` with the newly installed Operations client credentials. Owner reauthorization is required. The OAuth handoff and multi-calendar availability remain disabled, and public access, contact, CRM writes, Calendar writes, and booking remain gated.
- Google publishing/verification and reauthorization have not been performed. Exact-scope validation and Calendar API smoke tests remain outstanding.

## Google domain ownership checkpoint — 8 December 2026 (later)

- The owner completed Google Search Console Domain-property verification for `nourchkair.com` using a DNS TXT record through Cloudflare and reports that Google confirmed ownership. The verification value is not recorded.
- OAuth branding/data-access verification and app publishing remain unsubmitted. The owner reports that counsel reviewed and approved the current English/French disclosures against production email flags and planned Google Workspace use, with no edits requested. This is owner-reported; no counsel correspondence was reviewed.
- The factual counsel-review record, including configuration and reviewed questions, is in [`oauth-email-counsel-review.md`](oauth-email-counsel-review.md). No policy or production-setting changes were made as a result.

## Limited public chat/voice rollout — 8 December 2026 (later)

- At the owner's direction, production `PUBLIC_ACCESS` is now `true` and `BETA_ACCESS_REQUIRED` is `false`. Worker version `e311d802-6d18-40aa-9dac-ce04a0380905` is active at 100%.
- Post-deploy read-only checks returned HTTP 200 for Worker health and public metadata without an access key. Authenticated production status confirmed the public/beta settings and showed all receptionist D1 flags remain false.
- Public contact, inquiry, availability, booking, appointment changes, visitor transactional email, CRM/Sheets writes, Calendar invitations, Google writes, multi-calendar availability, and OAuth handoff remain off. Google OAuth remains External/Testing; the Operations refresh token still requires owner reauthorization.
- This is a limited public Nupa chat/voice rollout, not full public booking/contact readiness. Worker unit tests passed 240/240, the build and Wrangler dry-run passed, but no real production chat or voice session was run as a post-deploy smoke test.

## Public Contact and booking release — 8 December 2026 (latest)

- At the owner's direction, public Contact, inquiry, availability, booking/change, Calendar-write, Google-write, and Sheets-sync capabilities were enabled. `PUBLIC_ACCESS=true`, `BETA_ACCESS_REQUIRED=false`, `PUBLIC_CONTACT_ENABLED=true`, and `ENABLE_CRM_WRITES=true`; the production D1 inquiry, availability, booking, change, and `google_writes_enabled` flags are true.
- Worker `fd236e0b-2c45-43e9-b577-81c2feb5262d` is active at 100%. Health and public metadata returned HTTP 200; a public Contact session returned HTTP 201; a read-only availability request returned HTTP 200 with 24 verified slots. No visitor inquiry or booking was submitted.
- OAuth remains External/Testing. The owner authorized the Operations client for the four approved scopes (`spreadsheets`, `calendar.events`, `calendar.events.freebusy`, `drive.file`); a production token/scope check and FreeBusy across both configured calendars passed. OAuth handoff remains disabled. The Testing refresh grant may expire after seven days; no OAuth verification or publishing was performed.
- The production D1→Sheets sync returned success. A production admin-only synthetic test created/read/cleaned a temporary Sheet and created/read/rescheduled/cancelled a Calendar Meet event without guests. Both temporary synthetic-write environment gates were disabled again; the route returned 403 after the final deployment.
- Daily aggregate activity summaries to the owner were enabled separately, using the existing 09:00 `America/Toronto` schedule; they contain counts/usage, not visitor details. Visitor transactional email, appointment reminders, recovery, owner event notifications, and Calendar attendee invitations remain off. The previous counsel approval was reported against the earlier disclosure/configuration state; review current visitor-email disclosures before enabling visitor messages or invitations. Privacy retention/deletion enforcement also remains unconfigured and must not be represented as automatic.
- Tests passed 242/242; build and Wrangler dry-run passed. No real production chat/voice session or visitor booking was initiated as part of this release.

## Legal disclosure update — 8 December 2026 (v2.0)

- The bilingual Privacy Policy and Terms were updated and published as **Version 2.0**, effective 8 December 2026. Latest Pages deployment: [`6c41915e.nourchkair.pages.dev`](https://6c41915e.nourchkair.pages.dev); the custom-domain Privacy and Terms pages both return HTTP 200 and show v2.0.
- The update discloses the active daily 09:00 `America/Toronto` owner-only aggregate activity/AI-usage report and its non-identifying contents. It also describes conditional appointment emails, including 24-hour and 1-hour reminders, and states that visitor email and reminders are currently disabled.
- Browser and Worker Nupa consent now use `2026-12-08-v2.0`. Worker `8c0e77cc-4e73-40a9-8ebf-41feffae7c30` is active at 100%; Nupa conversations require acceptance of the current Terms and Privacy. Contact continues to use its separate versioned Privacy authorization. No database migration or OAuth change was made.
- Production admin checks confirm the activity-summary flag, capability, and daily preference are on; the reminder capability is absent and reminder/visitor-transactional-email flags remain false. Per-booking owner notifications and Calendar attendee invitations remain off. OAuth remains External/Testing.
- The earlier counsel approval was owner-reported for v1.9 and the earlier configuration. It has not been extended to v2.0; counsel review of the current disclosures remains pending before enabling visitor-facing email, appointment reminders, or Calendar invitations. Privacy deletion/retention enforcement remains unconfigured.
- Verification: 242 Worker tests, 310 site checks, and 72 legal checks passed. Public health, D1, and both published policy pages returned HTTP 200.

## Production D1 retention and disclosure release — 8 December 2026 (v2.1)

- English/French Privacy and Terms **v2.1** were published on Pages deployment `21d064bb.nourchkair.pages.dev`; the custom-domain pages serve v2.1. Latest Pages deployment is `c038e122.nourchkair.pages.dev`. Worker `e87879d2-a84e-4933-ae6a-13cd231f261e` is active and enforces consent `2026-12-08-v2.1`.
- Browser and Worker use `2026-12-08-v2.1`; Nupa requires acceptance of the current combined Terms/Privacy version. Contact continues to use its separate versioned Privacy authorization.
- Post-release browser QA found the Worker was public but the homepage client still hard-coded the beta gate. Commit `14fd5c5` makes the Nupa client public on deployed origins while preserving the gate on localhost, and bumps the entry/module asset URLs. Pages deployment `c038e122` is live; browser QA confirmed the private-beta prompt is gone and Nupa reaches its ready state. No message was sent and no voice session was started.
- Production D1 migration `0018_privacy_retention_indexes.sql` is applied; it adds age-query indexes only. The selected schedule is 365 days for inquiries/contact details, 365 days after appointment end or cancellation, 730 days for consent evidence, and 30 days for local service-email records/delivery events.
- The schedule was proposed and explicitly approved in production D1 through the admin API at **2026-12-08 14:54:54 UTC**. As of the **15:00 UTC** admin check, status reported automatic retention enabled and `nupa_database_only`; no cleanup run was yet recorded.
- The Worker runs bounded batches on its existing 10-minute cron. Contact details and owner linkage are scrubbed after 365 days when linked records and active work permit; a minimal contact row may remain solely to preserve consent evidence until 730 days. Active operations/requests and queued/sending emails are protected. Automatic retention does not modify Google Calendar or Sheets.
- Counsel review of v2.1 is not confirmed; the previous owner-reported counsel approval applied to v1.9. Keep visitor transactional email, 24-hour/1-hour reminders, recovery, owner event notifications, and Calendar attendee invitations off. OAuth remains External/Testing; the daily owner summary remains enabled at 09:00 America/Toronto.
- Read-only production preflight on 8 December 2026 found 0 contacts, inquiries, bookings, consents, or deletion requests; 2 email jobs, 6 email webhook events, 9 sessions, and 81 session messages. No CRM rows were eligible for age-based deletion at activation.
- Verification: Worker tests **245/245**, site validation **310/310**, legal validation **72/72**, Wrangler production dry-run, Worker health, public policy pages, D1 migration status, and authenticated admin retention/notification status checks passed.

The dated sections below preserve the 7 December checkpoint as a historical snapshot; they are superseded only where this update explicitly records a later verification.

## Legal and consent review

- The published English/French Privacy Policy and Terms pages at [`/privacy/`](https://nourchkair.com/privacy/) and [`/terms/`](https://nourchkair.com/terms/) were reviewed and show **Version 1.9**.
- The owner selected **December 7, 2026** as the v1.9 effective date. Pages deployment completed successfully at `https://9f244ab7.nourchkair.pages.dev`; read-only live-page verification on the custom domain confirmed both Privacy and Terms show **“Version 1.9 · Effective December 7, 2026”** in English and **“Version 1.9 · En vigueur le 7 décembre 2026”** in French.
- `npm run validate:legal` passed **71/71**. This verifies repository-level checks only; it is not legal review or evidence of compliance.
- **Owner-confirmed:** Canadian privacy-counsel review and qualified French-language review are complete and approved, per the owner's latest instruction. No counsel correspondence or independent confirmation was reviewed here. The owner’s v1.9 audience assessment is recorded separately in [`phase-2.9-v1.9-owner-audience.md`](phase-2.9-v1.9-owner-audience.md); it is not a Google-policy certification.
- Browser and Worker source both use consent version `2026-12-06-v1.9` (`src/ai-nour/companion.js`, `ai-nour/src/privacy/consent.js`). Cloudflare identifies Worker `4fd31f53` as active/latest, deployed 6 December at 19:15:28 UTC; its code view did not expose the deployed consent constant. Source, published page, and deployed-runtime alignment is **unverified and a release blocker**.

## Owner-confirmed items

- The owner confirms desktop/mobile acceptance is complete. This is recorded as owner-confirmed, not as independently rerun or verified in this review.
- The owner reports the exposed OAuth client secrets were rotated and replacement credentials securely prepared. This is owner-reported; the replacement credentials are **not installed** in the Worker. No credential values or storage locations are recorded here.
- The owner directed treating the pre-rollout FreeBusy check as done. Calendar sharing was verified at `freeBusyReader` (“See only free/busy (hide details)”), but **no Nupa/API-level FreeBusy smoke test was run**. This record does not claim one occurred.
- The owner confirms Gemini billing/headroom and Cloudflare plan tier are good and directs marking those checks resolved. These are owner-attested resolutions; the prior dashboard review's billing-project discrepancy and the Cloudflare tier were not independently rechecked in this update.

## Provider review

| Area | Observed or reported status | Still unknown / not implied |
| --- | --- | --- |
| Google OAuth | Console review showed External/Testing with one test user. Data Access matched the four approved scopes: `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, and `drive.file`; Gmail, Docs, and CalendarList scopes were absent. | Existing production grant validity and exact granted scopes; verification or publishing approval. Verification is not required while the app remains in Testing. |
| Calendar | The Horizon2 calendar sharing permission was verified as free/busy-only. Both availability IDs are in source configuration; bookings remain targeted to `GOOGLE_CALENDAR_ID`. | The source configuration is not proof that the deployed Worker uses both IDs. No API-level FreeBusy call was made. |
| Gemini / Google billing | AI Studio showed **Pro / Tier 1 Prepay** under **Portfolio Nour**; Cloud Billing previously listed project **AI Nour** as billing-disabled. The owner now confirms billing/headroom are good and asks that this be marked resolved. | Resolution is owner-attested; the billing-project relationship/headroom were not independently rechecked in this update. |
| Cloudflare | The owner confirms the plan tier is good and asks that this be marked resolved. | Owner-attested; the plan tier was not independently rechecked in this update. |
| Resend | Read-only dashboard review showed the sending domain verified and a webhook configured with six event types. A visible successful delivery response for the controlled direct send showed HTTP 200, `ok: true`, and `applied: true`. Cloudflare's secret list contains `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET` (values not inspected). A read-only aggregate query against production D1 `email_jobs` returned no rows. | Production `EMAIL_SEND_ENABLED` is `false`. `PRODUCTION_RECEPTIONIST_ACTIVATION_ENABLED` and `PRODUCTION_RECEPTIONIST_CAPABILITIES` were not present in the runtime-variable list. The direct send does not verify the Worker's queued path. No new email was sent as part of this check. |

## Deployed Worker check — 7 December 2026

- Cloudflare identifies Worker version **`4fd31f53`** as the active/latest deployment, deployed **6 December 2026 at 19:15:28 UTC**. Its dashboard code view did not expose readable deployed source, so the deployed `CONSENT_VERSION` could not be confirmed.
- Local browser and Worker source changed to consent `2026-12-06-v1.9` in commit `2417fb3`, timestamped 7 December 2026. The active deployment predates that commit; this makes a consent-version mismatch plausible, but is not proof of the exact deployed constant. Treat consent alignment as **unverified and unresolved**.
- Cloudflare's current production runtime variables show `BETA_ACCESS_REQUIRED=true`, `PUBLIC_ACCESS=false`, and `EMAIL_SEND_ENABLED=false`. This conflicts with older deployment notes that describe public access as enabled; no configuration was changed.
- The Cloudflare secret list contains `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET`, but their values and validity were not inspected. The production activation variables above were not listed, and source defaults leave the production capability gate off unless explicitly configured.
- The owner selected a test-first Resend rollout. Production `email_jobs` was empty at the time of a read-only aggregate query. The available admin process endpoint in source can process up to 10 due jobs and requires the private admin bearer; there is no one-job test enqueue/process path available from this workspace. No email was sent and no Resend activation variables were changed.

## Remaining rollout gates

1. Verify deployed Worker consent and resolve the observed `BETA_ACCESS_REQUIRED=true` / `PUBLIC_ACCESS=false` discrepancy before relying on the published experience.
2. The owner has marked Gemini billing/headroom and Cloudflare tier resolved; record as owner-attested, not independently verified.
3. Keep OAuth External/Testing. Do not verify, publish, or reauthorize until all prerequisites are complete and separately approved. Existing token validity/scopes remain unknown.
4. Migration `0017` remains unapplied; replacement OAuth credentials and callback secrets remain uninstalled; the callback and two-calendar availability configuration are not deployed. These require a separately approved rollout sequence.
5. Resend is not enabled: the live send variable is false and production activation variables were not listed. The production email queue was empty, and a safe one-job Worker-queue test path is not available from this workspace. Provide an isolated test path or approved one-job test enqueue/process mechanism before scheduled processing is enabled; do not assume a direct Resend test validates that path.

No OAuth reauthorization, app publishing, production variable change, migration, feature activation, provider-setting change, email send, or deployment occurred for this checkpoint.
