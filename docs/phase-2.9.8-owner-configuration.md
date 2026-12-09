# Phase 2.9.8 — owner configuration and approval guide

**Status: prepared for owner/legal review; no choices below authorize account, DNS, credential, provider, production, migration, or deployment changes.** This guide consolidates the outstanding decisions for the accepted local candidate. The test values and previews are synthetic.

**Phase 2 test-window addendum (2026-12-09):** The owner separately authorized a US$2.00 aggregate real-provider cap, inclusive of outstanding reservations and uncertain usage, for 11:35 a.m.–2:35 p.m. America/Toronto. The owner reports approved non-production key provenance and confirms the provider hard stop/headroom. The ignored local credential file passes the non-empty shape check and mode `0600`; its value was not shared or read. A read-only Google Cloud Console check showed the selected `ai-nour` project has no linked billing account and did not identify the test key's project or verify its spend boundary/headroom. No provider request was made. See the Phase 2 reliability report.

> **Historical checkpoint:** This guide records the earlier Phase 2.9.8 preparation state and predates the 8 December 2026 v2.1 production release. Its old “retention unset/not enabled” statements and proposed decisions are superseded by [`phase-2.9-v1.9-release-readiness.md`](phase-2.9-v1.9-release-readiness.md) and [`privacy-response-procedure-v1.5.md`](privacy-response-procedure-v1.5.md). The current D1-only schedule is approved and enabled; visitor reminders remain off.

**Decision update:** The production Google project is `ai-nour` (do not create/switch to `ai-nour-prod`), and Resend is the sole transactional email provider. Google Data Access no longer lists `gmail.send` or `gmail.compose`; the Gmail API remains enabled but unused. A controlled direct Resend email was delivered and its sent/delivered webhooks were acknowledged, but this does not validate the Worker queue path or enable production sending. See the OAuth and Phase 2.9.6 handoffs for current status.

## Decision summary

| Item | Previously recorded state | Recommended next decision | Approval/status |
| --- | --- | --- | --- |
| Nupa eligibility/consent | Published English/French policy pages show v1.9 effective 7 December 2026; browser and Worker source use `2026-12-06-v1.9`. | Verify deployed Worker consent alignment. | Owner confirms Canadian privacy-counsel and qualified French-language review are complete and approved. The effective date is live and verified in both languages. Active Worker version is `4fd31f53`; its consent code remains unverified. See [`phase-2.9-v1.9-release-readiness.md`](phase-2.9-v1.9-release-readiness.md). |
| Google | Project `ai-nour` is selected; app remains External/Testing. Data Access matches the four approved scopes; Gmail, Docs, and CalendarList are absent. | Keep the four-scope source request and do not reauthorize/publish before explicit rollout approval. | Callback implemented/tested and Operations redirect registered, but callback is not deployed. Existing token scopes/validity are unknown. Owner reports exposed client secrets rotated and replacement credentials securely prepared; they are not installed. |
| Calendar | Code checks both configured availability calendars while booking writes remain targeted to `GOOGLE_CALENDAR_ID`; Horizon2 sharing is `freeBusyReader`. | Keep the read-only sharing model; any API-level probe requires separate approval and a valid current grant. | Owner directed treating the pre-rollout FreeBusy check as done. No Nupa/API-level FreeBusy smoke test was run. The source IDs are not deployed until an approved Worker rollout. |
| Email | Resend is the sole transactional provider. | Provide an isolated one-job Worker-queue test path before activating scheduled delivery. | Read-only review showed verified sending domain, six configured webhook events, and a successful direct send/delivery webhook. Cloudflare lists `RESEND_API_KEY` and webhook-secret names, but values/validity were not checked. Production email queue was empty; `EMAIL_SEND_ENABLED=false`; activation variables were not listed; no safe one-job queue path is available from this workspace. |
| CRM retention | No automated age-based CRM schedule is active; the four periods are source defaults and no managed D1 value is written by this candidate. | Use the approved target schedule below for future policy configuration; implement age-based deletion only after separate authorization and tested design. | Targets approved for the candidate; not applied to managed D1 and not enforced. |
| Privacy wording | Published v1.9 pages are live in English and French; the owner selected 7 December 2026 as the specific effective date. | No remaining Pages action for the effective-date label. | Owner confirms Canadian privacy-counsel and qualified French-language review are complete and approved. Pages deployment succeeded at `https://9f244ab7.nourchkair.pages.dev`; both languages were verified live. Active Worker version is `4fd31f53`; its consent code remains unverified. See the v1.9 readiness checkpoint. |
| Real-provider acceptance | Earlier owner-confirmed desktop/mobile acceptance, Gemini billing/headroom, and Cloudflare tier; the 2026-12-09 test cap/window is separately authorized. | Retain attribution for the earlier confirmation; identify the exact test-key project and independently verify current provider-side headroom and an enforceable hard stop before any call. | US$2.00 aggregate maximum, including outstanding reservations and uncertain usage, authorized for 2026-12-09 11:35 a.m.–2:35 p.m. America/Toronto. Owner confirms approved non-production provenance and a hard stop; the read-only Console check did not identify the test-key project or verify its spend boundary/headroom. No provider call was made. |
| Production | Receptionist, sending, Calendar-write, and deletion controls remain independently gated in source. The production voice gateway is a pre-existing deployment/control and is not changed by this candidate. | Authorize each capability separately only after combined acceptance and operational readiness. | No production activation authorized. |

## 1. Google OAuth project, scopes, and authorization

### Recommended configuration

1. Use the existing Google Cloud project `ai-nour` for production. Do not create/switch to `ai-nour-prod`. Keep development credentials separate and create distinct production **Operations** and **Admin** OAuth clients in `ai-nour`.
2. Use only the APIs required by approved integrations: Sheets, Calendar, Drive, and OpenID Connect for administrator sign-in. Gmail API remains enabled but unused; do not request Gmail scopes or add Gmail API calls.
3. The current source OAuth request is:
   - `https://www.googleapis.com/auth/spreadsheets` — approved CRM Sheet.
   - `https://www.googleapis.com/auth/calendar.events` — deterministic event create/update/cancel and lookup.
   - `https://www.googleapis.com/auth/calendar.events.freebusy` — availability.
   - `https://www.googleapis.com/auth/drive.file` — app-created files/backups where that separate feature is approved.
4. By owner direction, `documents.readonly` and `calendar.calendarlist.readonly` have been removed from the source OAuth request because no Docs or CalendarList feature consumes them. Google Cloud Data Access was updated and verified to match the current four-scope request. The existing token/grant may still contain previously authorized scopes.
5. The Admin client should request only `openid`, `email`, and `profile`; it must not receive Sheets, Calendar, or Drive scopes. Gmail scopes remain removed and must not be added.

### Console sequence (only after approval)

1. Review the current project's OAuth **Data Access** and client list; the 27 Nov audit is historical, not a live audit. Keep project `ai-nour` and create the separate production Operations/Admin clients there.
2. Set the approved brand, support/developer contact, homepage `https://nourchkair.com`, Privacy `https://nourchkair.com/privacy/`, Terms `https://nourchkair.com/terms/`, and authorized domain `nourchkair.com`. The Console was previously recorded under the name “AI Nour”; use “Nupa” only after the owner approves the branding and any required verification.
3. Configure Operations and Admin clients separately. The Operations client has the exact redirect `https://api.nourchkair.com/oauth/google/callback`; its callback is implemented and reviewed in source but the code and migration are not deployed. The new Admin client has no redirect until a private Admin hostname and callback are approved; keep the existing development client unchanged for localhost.
4. Update the OAuth brand to Nupa and verify the currently published bilingual policy links and contact details. Prepare sensitive-scope evidence for the exact current four-scope request after Google Cloud Data Access is synchronized; do not submit verification or publish until all remaining release gates pass. External Testing refresh tokens are short-lived (historically seven days); a durable production token requires the approved publishing/verification path and a fresh offline authorization.
5. The two newly created client secrets appeared in the Console tool transcript; the owner reports both have been rotated. Do not use the exposed values. Once release-approved, deploy the callback with migration `0017` and the necessary separate Worker secrets, then reauthorize the owner with exactly the current four-scope set. Use the protected local one-time handoff; install replacement client credentials/refresh token only as Worker secrets. Never put OAuth credentials in a browser, Pages bundle, repository, CRM Sheet, or this document. Do not request Gmail scopes.

### Calendar ownership and working policy

- `GOOGLE_CALENDAR_ID` remains the appointment-write destination. `GOOGLE_CALENDAR_AVAILABILITY_IDS` is the comma-separated set checked for conflicts (the owner has specified the personal and Horizon2 Operations calendars). Confirm the authorized OAuth account can read FreeBusy on both. Business timezone, working hours/exceptions, duration, notice, buffer, horizon, Meet requirement, and the operator who resolves uncertain outcomes remain owner policy decisions.
- Current defaults are 20-minute weekday appointments, 09:00–17:00 `America/Toronto`, 24-hour notice, 15-minute buffer, 14-day horizon, and Google Meet. Treat these as implementation defaults, not a confirmed owner schedule.
- Recommend a dedicated owner-controlled calendar for future synthetic acceptance. Keep test events attendee-free; with `CALENDAR_INVITES_ENABLED=false`, create/update/cancel requests use `sendUpdates=none`. Verify event state before marking an operation successful. Calendar/D1 cannot share a transaction; ambiguous writes stay pending for reconciliation.
- OAuth Calendar writes, public receptionist capability flags, and any Google Calendar test event require separate authorization. No calendar was contacted in this work.

## 2. Resend Free, sender identity, DNS, webhook, and administrator address

### Recommended settings (not an authorization to configure)

| Setting | Recommended value | Decision required |
| --- | --- | --- |
| Provider/plan | Resend Free; recorded as the preferred fixed-template provider | Confirm current account plan and limits before use. Historical reference: $0/month, 3,000/month, 100/day, no overage; reconfirm in the account. |
| Sending domain | `mail.nourchkair.com` (subdomain, not root) | Confirm domain identity and that it does not conflict with existing mail. |
| From | `Nupa <appointments@mail.nourchkair.com>` | Approve sender name/address. |
| Reply-To | Optional `nourchkair@gmail.com` | Decide whether replies should go to Nour; leave unset otherwise. |
| Administrator notifications | One address via `EMAIL_INTERNAL_TO`; legacy fallback is `ADMIN_EMAIL` | Confirm the exact address and notification types. Never accept a visitor-supplied recipient. |
| Webhook | `https://api.nourchkair.com/api/webhooks/resend` | Configure only after endpoint, DNS, and production authorization are independently approved. |
| Webhook events | `email.sent`, `email.delivered`, `email.bounced`, `email.complained`, `email.delivery_delayed`, `email.failed` | Confirm exact events in Resend before saving. |
| API key | Sending-only, restricted to the approved domain if supported | Store server-side only; do not use an account-wide key. |
| Sending default | `EMAIL_SEND_ENABLED=false` | Keep off until an explicitly approved test send and activation. |

### DNS and webhook procedure

- Do not copy record values from an old document or construct them by hand. If authorized to create the Resend domain, copy every current record from **Resend → Domains → Records** and review it before any DNS edit. Provider may offer TXT/MX or CNAME records; the account's current view is authoritative.
- Cloudflare records for mail authentication must be DNS-only where Resend requires it. Do not replace or duplicate the root SPF/DMARC record. Review existing DMARC before adding a policy at `_dmarc.mail`.
- Create the webhook only after the endpoint is approved and reachable; store its Svix signing secret as a Worker secret. Do not put the webhook secret in source or in browser settings.
- At the time this guide was prepared, no account/DNS changes or webhook/API-key installation had been performed. The later owner-reported Resend setup and controlled-send result are recorded above and in the Phase 2.9.6 handoff; no production Worker mail activation is implied.

### Synthetic bilingual template previews

These are exact fixed-template text previews generated from synthetic records (`Alex Example` / `Alex Exemple`, `SYNTH-APPT-001`, a reserved `.invalid` Meet URL). They are not live messages.

**English — appointment confirmation**

```text
Subject: Nupa — appointment confirmed

Hello Alex Example,

Your appointment with Nour is confirmed (arranged through Nupa) for Thursday, January 21, 2027 at 10:00 a.m. (America/Toronto).
Duration: 20 minutes.
Google Meet: https://meet.example.invalid/synthetic
Appointment reference: SYNTH-APPT-001

To reschedule or cancel, use appointment management in Nupa. If you lost access to your browser, choose “Recover an appointment” and use this reference and the appointment email address.

Nupa is an independent AI portfolio assistant operated by Nour Chkair. Nupa is not Nour Chkair and does not speak for him.
```

**Français — confirmation de rendez-vous**

```text
Objet : Nupa — rendez-vous confirmé

Bonjour Alex Exemple,

Votre rendez-vous avec Nour, organisé par Nupa, est confirmé : jeudi 21 janvier 2027 à 10 h 00 (America/Toronto).
Durée : 20 minutes.
Google Meet : https://meet.example.invalid/synthetic
Référence du rendez-vous : SYNTH-APPT-001

Pour reporter ou annuler, utilisez la gestion de rendez-vous dans Nupa. Si vous avez perdu l’accès au navigateur, choisissez « Récupérer un rendez-vous » et utilisez cette référence ainsi que l’adresse courriel du rendez-vous.

Nupa est un assistant de portfolio indépendant basé sur l’IA, exploité par Nour Chkair. Nupa n’est pas Nour Chkair et ne parle pas en son nom.
```

The fixed library also contains inquiry acknowledgement, reschedule, cancellation, reminder, and verification-code templates in English/French. Inquiry acknowledgements state the inquiry was recorded for review; owner notifications contain only an opaque record reference and a pointer to the private admin dashboard. Confirmation, reschedule, and cancellation have distinct subjects and do not claim a notice was delivered until the provider reports it. Review all fixed copy before enabling mail.

## 3. Approved target CRM retention schedule (not an active cleanup job)

These periods are the approved v1.5 target defaults and are defined in source. This candidate does **not** write them to managed production D1, apply a migration, or create/enable age-based CRM deletion. The D1 policy remains unset unless separately configured; the administrative preview and manual request workflow are not an age-based deletion job.

| Data class / field | Approved target | Starting event |
| --- | ---: | --- |
| Contacts and inquiries — `contactsAndInquiriesDays` | **365 days** | From last meaningful interaction or resolution. |
| Appointments after end — `appointmentsAfterEndDays` | **365 days** | From appointment completion or cancellation. |
| Consent evidence — `consentEvidenceDays` | **730 days** | From capture or latest scope change. |
| Email metadata — `emailMetadataDays` | **30 days** | From the latest provider event; queued/sending local jobs are excluded from current cleanup until status changes. |

Conversations/messages are separately configured for a 7-day rolling period; operational/error logs are separately described as up to 30 days. Cost, security, audit, idempotency, and privacy tombstone records need a distinct minimization/retention decision because they can be required for accounting, abuse prevention, or suppression after deletion. External provider copies are not automatically erased by a D1 schedule. The current privacy service leaves unknown/unverified external outcomes partial and requires operator verification for Google Sheets, Calendar, Resend, and inbox copies.

The current source exposes these defaults to the local privacy admin as editable proposal values, but the schedule is not written or approved in a managed D1 database by this branch. Saving/approving a D1 proposal does not create an age-based deletion job. Production request deletion still requires independent server settings, the `privacy_deletion` production capability, an approved D1 policy and an owner-reviewed request. No deletion setting or production capability is enabled by this candidate.

## 4. Privacy policy and consent-version review

The candidate English/French Privacy Policy and Terms are v1.5 review copy. Canadian counsel and a qualified French-language reviewer must complete review before publication. They should confirm wording that:

1. Distinguishes the approved 365/365/730/30-day targets from current cleanup and the not-yet-implemented age-based CRM deletion job.
2. Describes actual inquiry fields, separate consent scopes, request/ownership verification, and that an acknowledgement is not completion.
3. Explains first-party appointment confirmation, Calendar uncertainty, email delivery limits, and deletion checks across D1, Sheets, Calendar and provider/inbox copies.
4. Keeps “effective upon publication—date to be set when publication is approved” until publication receives separate approval. Avoid provider-deletion or zero-retention promises.

The v1.5 source candidate now uses consent identifier `2026-12-04-v1.5` in the browser and Worker. The identifier is not a publication/effective date. Existing v1.4 or incomplete acceptance is non-current and must be re-accepted before guarded operations; the Worker requires an affirmative age confirmation and separate affirmative Terms/Privacy acceptance. Do not retroactively claim the new text was previously accepted. This source change does not publish pages or update a managed Worker.

## 5. Real-provider/device acceptance budget and isolated setup

### 2026-12-09 authorized window (conditional; no provider calls yet)

- The owner authorized a maximum **US$2.00 total real-provider spend**, including outstanding reservations and uncertain usage, for **2026-12-09 11:35 a.m.–2:35 p.m. America/Toronto**. This is an aggregate hard ceiling for the test window, not $2 per call or test. There is no automatic extension.
- Do not change the existing app controls: **$2/day**, **$15/calendar-month**, 600 cumulative active voice seconds per anonymous owner per UTC day, two global concurrent connections, 10-minute session maximum, current token/day limits and reservation/settlement logic. Keep automatic reload/credits, model, voice, and public settings unchanged.
- The Worker ledger is an estimate/reservation control, **not a provider-enforced billing ceiling**. No provider-side hard stop/headroom has been verified. Before any call, verify non-production account/project headroom and an enforceable provider-side stop no higher than the remaining aggregate cap; include all active holds and uncertain usage. If the total cannot be bounded, make no provider call. No provider request was made.
- Do not include Calendar, Sheets, CRM, Resend, email, or Google OAuth credentials in the voice test. Those are separate external-acceptance gates below.

### Device-test topology prepared by this branch

The mock HTTPS harness remains the default (`NUPA_DEVICE_TEST_MODE=mock`). Optional `worker-proxy` mode is test-server-only: HTTPS static page → pinned loopback Worker at `http://127.0.0.1:8789`; it forwards HTTP and the gateway WebSocket, allows only first-party assistant routes, blocks admin/webhook/CRM paths, blocks redirects, and returns a local 502 when the Worker is unavailable. `?ainour-device-test=1` remains HTTPS/private-LAN/same-origin-only, rejects `ainour-api`, and cannot fall back to `api.nourchkair.com`. The Worker listens on loopback and keeps any test API key server-side. No credential is embedded in HTML/JavaScript.

**Provider steps are permitted only within the specifically authorized window and after the key, account headroom, and provider-side hard stop have been verified; schedule the physical-device portion with the owner if it is still needed.** The exact setup sequence is:

1. Assign/record the Mac's private Wi-Fi IPv4 address (example only: `192.168.1.40`). Do not use a public tunnel, production API origin, DNS change, or port forwarding. Build the approved candidate: `npm run build`.
2. In `ai-nour/`, create a unique persistence directory outside the repository for this test window. Apply migrations locally and explicitly:

   ```sh
   LOCAL_D1_DIR="$HOME/.local/share/nupa/phase-2.9.8-device-test-$(date +%Y%m%d-%H%M%S)"
   mkdir -p "$LOCAL_D1_DIR"
   node_modules/.bin/wrangler d1 migrations apply ai-nour-phase1-dev --local --persist-to "$LOCAL_D1_DIR" --force
   ```

3. Once an approved non-production key is available, it may be installed in ignored file `ai-nour/.dev.vars.device-test` with mode `0600`, containing **only** the owner-approved non-production `GEMINI_API_KEY`. Installing it does not authorize starting the Worker or making a provider call; first verify provider-side spend headroom and a hard stop. From the repository root, if the file does not already exist:

   ```sh
   umask 077
   if [ -e ai-nour/.dev.vars.device-test ] || [ -L ai-nour/.dev.vars.device-test ]; then
     printf '%s\n' 'File exists; do not overwrite it. Resolve its provenance first.' >&2
   else
     ( umask 077; set -C; : > ai-nour/.dev.vars.device-test ) &&
       chmod 600 ai-nour/.dev.vars.device-test &&
       nano ai-nour/.dev.vars.device-test
   fi
   ```

   In the local editor, enter the single `GEMINI_API_KEY=` line and paste the key directly there; never place it in a command argument, shell history, browser, screenshot, or report. Save, exit, reapply `chmod 600`, then verify the mode with `test "$(stat -f '%Lp' ai-nour/.dev.vars.device-test)" = "600"`. Verify the file contains only one nonempty `GEMINI_API_KEY` assignment without printing its value. The file is covered by `.gitignore` (`.dev.vars.*`). Do not add Google, Resend, OAuth, CRM, Calendar, or admin secrets. If the file already exists, do not truncate it; resolve its provenance first.
4. Start the Worker in Terminal 1, bound to loopback, with that isolated D1 and conservative rates. Do not use a production config or `--remote`:

   ```sh
   cd ai-nour
   node_modules/.bin/wrangler dev --local --ip 127.0.0.1 --port 8789 \
     --persist-to "$LOCAL_D1_DIR" --env-file .dev.vars.device-test \
     --var APP_ENV:development --var PUBLIC_ACCESS:true --var ADMIN_ENABLED:false \
     --var TEXT_PROVIDER:gemini --var LIVE_PROVIDER:gemini --var VOICE_GATEWAY_ENABLED:true \
     --var DAILY_SPEND_CAP_USD_MICROS:2000000 --var MONTHLY_SPEND_CAP_USD_MICROS:15000000 \
     --var LIVE_SESSION_SECONDS:600 --var MAX_LIVE_SESSION_SECONDS:600 \
     --var MAX_LIVE_TOKENS_PER_DAY:20 --var LIVE_TOKEN_RESERVATION_USD_MICROS:80000 \
     --var LIVE_TOKEN_RESERVATION_PER_MINUTE_USD_MICROS:30000 --var LIVE_TOKEN_HOLD_SECONDS:900 \
     --var TEXT_INPUT_USD_PER_MILLION:0.30 --var TEXT_OUTPUT_USD_PER_MILLION:2.50 \
     --var LIVE_TEXT_INPUT_USD_PER_MILLION:0.75 --var LIVE_AUDIO_INPUT_USD_PER_MILLION:3.00 \
     --var LIVE_AUDIO_OUTPUT_USD_PER_MILLION:12.00 --var LIVE_TEXT_OUTPUT_USD_PER_MILLION:4.50 \
     --var ENABLE_CRM_WRITES:false --var CALENDAR_INVITES_ENABLED:false \
     --var CRM_SHEETS_SYNC_ENABLED:false --var EMAIL_SEND_ENABLED:false \
      --var PRIVACY_DELETION_ENABLED:false \
     --var ALLOWED_ORIGINS:https://192.168.1.40:8792
   ```

   Replace the example LAN IP in `ALLOWED_ORIGINS` with the actual private IP. The gateway flag is local-process-only; the D1 `live_enabled` control remains local to the newly migrated D1. Do not add any Google/Resend bindings or credentials. If the test key is absent, provider requests must fail rather than use another destination.
5. In Terminal 2, from the repository root, start the separately controlled HTTPS proxy:

   ```sh
   NUPA_DEVICE_TEST_MODE=worker-proxy \
   NUPA_DEVICE_TEST_WORKER_ORIGIN=http://127.0.0.1:8789 \
   NUPA_DEVICE_TEST_BIND=192.168.1.40 \
   NUPA_DEVICE_TEST_ADDRESS=192.168.1.40 \
   NUPA_DEVICE_TEST_PORT=8792 \
   npm run device-test:server
   ```

   Replace the two example addresses. Open only the printed `https://<private-IP>:8792/?ainour-device-test=1#/home` URL on the MacBook, iPhone, and Android devices on the same private Wi-Fi. The page is same-origin with its API; the API upstream is pinned server-side to loopback. A stopped Worker returns `DEVICE_TEST_WORKER_UNAVAILABLE`; never work around it by adding `ainour-api` or opening production.
6. Microphone access is allowed only after each test device validates the HTTPS certificate and receives normal user microphone permission. The harness creates a short-lived self-signed certificate; install/trust it only after explicit approval, through the device's normal certificate settings. Never bypass a browser warning. If a device does not show `window.isSecureContext === true`, do visual/text-only checks and do not request a microphone. Remove the certificate profile after the test; Ctrl-C stops the server and deletes its temporary private key.
7. Verify in DevTools that page/API traffic remains on the printed private origin, that there is no request to `api.nourchkair.com`, and that no long-lived key is present in request headers, bundles, local/session storage, or browser logs. Only the ephemeral owner token and one-use gateway ticket belong in the browser protocol. Test synthetic, non-sensitive prompts; record no raw audio. Stop immediately on unexpected network destinations, provider spend, or any write surface.
8. End Live, stop both local processes, remove `.dev.vars.device-test`, and preserve/delete only the isolated local D1 according to the separately approved test-record plan. This procedure is **prepared but not run with provider credentials**; no physical device was tested in this acceptance.

### Current mock verification

`npm run test:device-test-proxy` uses a test TLS certificate explicitly supplied as a CA to the local test client and loopback HTTP/WebSocket mocks. It verifies the upstream is pinned to `127.0.0.1`, admin and CRM paths are blocked, a simulated redirect to `api.nourchkair.com` is blocked before reaching the client, and an unavailable Worker yields a local 502 without fallback. This is destination-isolation evidence, not a real-provider or physical-device result.

## 6. Controlled Calendar and email acceptance (separate later authorization)

1. Before either test, record the approved source SHA, owner/operator, synthetic record IDs, separate test account/calendar/inbox, current billing headroom, time window, hard stop, and cleanup/verification owner. Use no visitor or third-party personal data.
2. **Calendar:** use the dedicated owner-approved test calendar and authorized operational OAuth client. Keep events attendee-free and `sendUpdates=none`; create one synthetic event/Meet, verify the event and stored revision, test only the specifically approved update/cancel path, then remove the test event and verify it is absent. Do not enable attendee invitations for this acceptance. Stop on an ambiguous provider response; reconcile before retrying.
3. **Email:** first review the English/French fixed previews above. After domain verification and explicit send approval, send one message to an owner-controlled inbox using a sending-only key and approved `EMAIL_INTERNAL_TO`/test recipient. Verify Resend acceptance and webhook state separately; acceptance is not delivery. Keep retries bounded and never blindly resend an uncertain message. Turn sending off after the test.
4. These tests require separate provider/account approvals and are not part of the device Live test. The present local Worker configuration intentionally has no Google/Resend secrets and has CRM, Calendar invitations, email, privacy deletion, and Sheet sync disabled.

## 7. Production activation, migration, deployment, and rollback

- Production receptionist behavior is a set of independent checks: `PRODUCTION_RECEPTIONIST_ACTIVATION_ENABLED`, explicit least-privilege `PRODUCTION_RECEPTIONIST_CAPABILITIES`, each D1 feature flag, and the relevant environment switch (`ENABLE_CRM_WRITES`, `EMAIL_SEND_ENABLED`, Calendar authorization, etc.). A D1 flag alone must not activate production behavior. Privacy deletion additionally requires `PRIVACY_DELETION_ENABLED`, the `privacy_deletion` capability, and an approved D1 schedule. Keep each capability default-off until separately authorized.
- The checked-in production config keeps CRM writes, Calendar attendee invitations, Sheet sync, and email sending off. The recorded public voice-gateway state predates this candidate and is not changed or re-authorized here; verify the live state read-only before any later operation. Do not infer it from this branch.
- For any future migration, confirm the accepted base/target SHA and exact migration files, take/verify the existing database backup, apply only after separate authorization, and use the established managed-D1 procedure. `0015` is additive; do not create an ad-hoc reverse migration. If a code release is rolled back, leave compatible additive tables in place unless a separately reviewed data-preserving repair is authorized.
- For a future deployment, record current Worker version and Pages deployment IDs immediately before release; use a clean, reviewed `main` SHA only after explicit authorization. Deploy a Worker compatible with the old client first, validate read-only behavior and gates, then Pages; monitor budget, leases, provider errors, uncertain operations, and external writes. Roll back to the recorded compatible Worker/Pages pair; do not erase usage, consent, or receptionist records to make rollback appear clean.
- No managed migration, merge, production flag change, account/DNS edit, credential installation, deployment, or rollback was performed for Phase 2.9.8.

## Owner approval checklist

- [ ] Confirm Google project split, exact OAuth scopes, Calendar ownership/ID, operating schedule, and verification/publishing plan.
- [ ] Confirm Resend Free/domain/sender/reply-to, administrator address, current DNS record review, webhook endpoint/events, and controlled-recipient procedure.
- [ ] Approve/revise the proposed CRM retention periods and separately approve legal text/effective dates and any consent-version change.
- [ ] Verify provider billing headroom and an enforceable hard stop for the already authorized US$2 aggregate test window; if provider automation leaves a device-only gap, separately confirm the owner-attended physical-device session and TLS trust procedure.
- [ ] Approve a controlled Calendar test event and separately approve a one-message email test; neither is authorized by this checklist alone.
- [ ] Only after combined acceptance, decide production capability flags, managed migration, deployment, and rollback owner. Each requires its own explicit authorization.

**Nothing is checked by this handoff.** The candidate remains unmerged and undeployed; no Phase 3 work is authorized.
