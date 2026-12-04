# Phase 2.9.8 — owner configuration and approval guide

**Status: prepared for owner/legal review; no choices below authorize account, DNS, credential, provider, production, migration, or deployment changes.** This guide consolidates the outstanding decisions for the accepted local candidate. The test values and previews are synthetic.

## Decision summary

| Item | Previously recorded state | Recommended next decision | Approval/status |
| --- | --- | --- | --- |
| Nupa eligibility/consent | 18+; portfolio remains open to everyone; current combined Terms/Privacy consent is `2026-11-27-v1.4`. | Keep unless legal review requires a material change. | Existing product/legal baseline; do not silently change it. |
| Google | A read-only Console audit on 27 Nov 2026 recorded development project `ai-nour`, External/Testing, one test user, and local-only redirects. Current Console/token state is unverified. | Keep development and production projects/clients separate; approve the exact minimum scopes and target calendar before reauthorization. | No new OAuth project, scope, publish, redirect, or token action authorized. |
| Calendar | Code requires `calendar.events` and `calendar.events.freebusy`; attendee invitations default off and provider updates use `sendUpdates=none`. | Select a dedicated owner-controlled calendar; retain attendee-free events and `sendUpdates=none`. | Calendar ID and operating policy require owner confirmation. |
| Email | Resend is the selected/preferred transactional integration; `EMAIL_SEND_ENABLED=false`; no account, domain, DNS, key, webhook, or message was set up here. | Resend Free, sender `Nupa <appointments@mail.nourchkair.com>`, one approved administrator recipient, and one controlled test send. | Provider preference is recorded; account/domain/send details remain approval gates. |
| CRM retention | No automated age-based CRM schedule is active; the four D1 policy periods are unset. | Review the proposed schedule below with legal; approve explicitly before any policy enforcement. | Not approved or enforced. |
| Privacy wording | English/French Phase 2.9.8 wording is a proposal; current consent remains v1.4. | Decide whether edits are material, approve dates/wording, and decide whether to issue v1.5 and request renewed consent. | Legal approval required. |
| Real-provider acceptance | No provider/device acceptance in this run; test-window authorization and current billing headroom are not available. | Proposed maximum incremental test budget: **US$2 total within one UTC day**, without changing existing controls. | Proposal only; not approved and not a provider-side hard cap. |
| Production | Receptionist, sending, Calendar-write, and deletion controls remain independently gated in source. The production voice gateway is a pre-existing deployment/control and is not changed by this candidate. | Authorize each capability separately only after combined acceptance and operational readiness. | No production activation authorized. |

## 1. Google OAuth project, scopes, and authorization

### Recommended configuration

1. Keep local/development OAuth separate. For a future production launch, create a separate production Google Cloud project (suggested name `ai-nour-prod`, or an owner-approved equivalent) and separate **Operations** and **Admin** OAuth clients.
2. Enable only the APIs required by the approved integrations: Sheets, Calendar, Drive, and OpenID Connect for administrator sign-in. Do not enable Gmail for the production send path.
3. Operational scopes currently required by code are:
   - `https://www.googleapis.com/auth/spreadsheets` — approved CRM Sheet.
   - `https://www.googleapis.com/auth/calendar.events` — deterministic event create/update/cancel and lookup.
   - `https://www.googleapis.com/auth/calendar.events.freebusy` — availability.
   - `https://www.googleapis.com/auth/drive.file` — app-created files/backups where that separate feature is approved.
4. The Admin client should request only `openid`, `email`, and `profile`; it must not receive Sheets, Calendar, or Drive scopes. Gmail `compose`/`send` and broad/unused Calendar/Drive scopes are not required by the receptionist path. Remove an existing scope only after checking every separate integration that uses it.
5. Before changing Calendar scopes, Nour should confirm that the target calendar is owned by the authorizing account. If it is, ask engineering/legal to assess whether `calendar.events.owned` can replace the broader events scope; this is not what current code requests and is not a drop-in Console-only change.

### Console sequence (only after approval)

1. Review the current project's OAuth **Data Access** and client list; the 27 Nov audit is historical, not a live audit. Confirm whether to retain the development project and decide whether to create the separate production project.
2. Set the approved brand, support/developer contact, homepage `https://nourchkair.com`, Privacy `https://nourchkair.com/privacy/`, Terms `https://nourchkair.com/terms/`, and authorized domain `nourchkair.com`. The Console was previously recorded under the name “AI Nour”; use “Nupa” only after the owner approves the branding and any required verification.
3. Configure Operations and Admin clients separately. Add only the localhost redirects required by their implemented local callback routes:
   - Operational helper: `http://localhost:8787/oauth/google/callback`.
   - Local admin sign-in: `http://127.0.0.1:8791/auth/google/callback`.
4. **Do not add** `https://api.nourchkair.com/oauth/google/callback` or a production admin redirect yet. The production operational OAuth callback route is not implemented; a redirect is valid only after the callback, state/CSRF validation, exact host, and rollout are implemented and reviewed.
5. Complete brand and sensitive-scope verification, then publish out of Testing only when the owner approves the project, exact scope list, public-facing brand, and verification package. External Testing refresh tokens are short-lived (historically seven days); a durable production token requires the approved publishing/verification path and a fresh offline authorization.
6. Install client secret/refresh token only as server-side Worker secrets. Never place OAuth credentials in a browser, Pages bundle, repository, CRM Sheet, or this document. Do not request Gmail scopes: Gmail Compose is restricted and would add verification/security-assessment work.

### Calendar ownership and working policy

- Owner decision needed: exact `GOOGLE_CALENDAR_ID`, whether the calendar is primary or dedicated, business timezone, working hours/exceptions, duration, notice, buffer, horizon, Meet requirement, and the operator who resolves uncertain outcomes.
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
- No account was created/changed, no DNS was changed, and no webhook/API key was installed in this acceptance.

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

## 3. Proposed CRM retention schedule (owner/legal decision required)

The following is a **working proposal only**. It is not configured, approved, or enforced. It applies to the four schedule fields accepted by the service; it does not create an automatic deletion job by itself.

| Data class / field | Proposed period | Proposed starting event and rationale |
| --- | ---: | --- |
| Contacts and inquiries — `contactsAndInquiriesDays` | **365 days** | From last meaningful inquiry/CRM update or resolution; supports a bounded period for responding to a professional inquiry, then minimizes stale leads. Earlier verified requests still follow the reviewed deletion process. |
| Appointments after end — `appointmentsAfterEndDays` | **365 days** | From appointment end/cancellation; provides a finite window for scheduling disputes, reconciliation, and follow-up without keeping appointment detail indefinitely. |
| Consent evidence — `consentEvidenceDays` | **730 days** | From capture or last scope change; retains a limited record of what optional permissions were granted/withdrawn. Legal reviewer should confirm the necessary proof period. |
| Email metadata — `emailMetadataDays` | **30 days** | From last provider event; aligns with the current published 30-day email/webhook wording and the historically documented Resend Free retention. Excludes queued jobs until they are processed. |

Conversations/messages are separately configured for a 7-day rolling period; operational/error logs are separately described as up to 30 days. Cost, security, audit, idempotency, and privacy tombstone records need a distinct minimization/retention decision because they can be required for accounting, abuse prevention, or suppression after deletion. External provider copies are not automatically erased by a D1 schedule. The current privacy service leaves unknown/unverified external outcomes partial and requires operator verification for Google Sheets, Calendar, Resend, and inbox copies.

If the owner approves periods, record the exact schedule and approver in D1 through the private admin flow. Approval of a schedule is not approval to enable deletion: production additionally requires `PRIVACY_RETENTION_POLICY_APPROVED`, `PRIVACY_DELETION_ENABLED`, the `privacy_deletion` production capability, the D1 policy approval, and an owner-reviewed process. Keep preview-only until every independent gate is authorized.

## 4. Privacy policy and consent-version review

The candidate's English and French Privacy text is a **proposal**. Legal review should decide whether to approve, revise, or reject language that:

1. Clarifies no automated CRM age-based schedule is active until one is approved.
2. Describes ownership/consent verification, a request/review step, and that acknowledgement is not completion.
3. Explains that deletion can span D1, Sheets, and Calendar; already delivered email cannot be recalled; provider copies may remain; some accounting/security/dispute records may be retained; and incomplete verification remains partial.
4. Reconciles the public-facing retention periods, the proposed CRM schedule, effective date, last-updated date, and English/French equivalence. Avoid promising provider deletion or zero retention.

Current implementation/consent remains `2026-11-27-v1.4` (effective 27 Nov 2026). If the reviewer determines a material policy/Terms change requires renewed acceptance, approve the next identifier (for example `2026-12-04-v1.5`) and update **both** `src/ai-nour/companion.js` and `ai-nour/src/privacy/consent.js`, plus the English/French legal pages and their displayed dates, in one reviewed change. A version bump makes existing v1.4 consent non-current for guarded operations; visitors must accept the current Terms/Privacy before those operations continue. Do not retroactively claim the new text was previously accepted. No consent version was advanced in this candidate.

## 5. Real-provider/device acceptance budget and isolated setup

### Proposed test envelope (not approved)

- Proposed maximum incremental Gemini spend: **US$2.00 in one UTC day** for one owner-supervised acceptance window. Stop earlier if the owner selects a lower ceiling, the application ledger reaches the ceiling, provider billing headroom is unclear, or any anomaly occurs.
- Do not change the existing app controls: **$2/day**, **$15/calendar-month**, 600 cumulative active voice seconds per anonymous owner per UTC day, two global concurrent connections, 10-minute session maximum, current token/day limits and reservation/settlement logic. Keep automatic reload/credits, model, voice, and public settings unchanged.
- The Worker ledger is an estimate/reservation control, **not a provider-enforced billing ceiling**. Before approval, the owner must independently verify the provider billing account's current headroom and choose the hard stop. No real-provider call or billing check was made here.
- Do not include Calendar, Sheets, CRM, Resend, email, or Google OAuth credentials in the voice test. Those are separate external-acceptance gates below.

### Device-test topology prepared by this branch

The mock HTTPS harness remains the default (`NUPA_DEVICE_TEST_MODE=mock`). Optional `worker-proxy` mode is test-server-only: HTTPS static page → pinned loopback Worker at `http://127.0.0.1:8789`; it forwards HTTP and the gateway WebSocket, allows only first-party assistant routes, blocks admin/webhook/CRM paths, blocks redirects, and returns a local 502 when the Worker is unavailable. `?ainour-device-test=1` remains HTTPS/private-LAN/same-origin-only, rejects `ainour-api`, and cannot fall back to `api.nourchkair.com`. The Worker listens on loopback and keeps any test API key server-side. No credential is embedded in HTML/JavaScript.

**After a separate owner-approved provider/device window only**, the exact setup sequence is:

1. Assign/record the Mac's private Wi-Fi IPv4 address (example only: `192.168.1.40`). Do not use a public tunnel, production API origin, DNS change, or port forwarding. Build the approved candidate: `npm run build`.
2. In `ai-nour/`, create a unique persistence directory outside the repository for this test window. Apply migrations locally and explicitly:

   ```sh
   LOCAL_D1_DIR="$HOME/.local/share/nupa/phase-2.9.8-device-test-$(date +%Y%m%d-%H%M%S)"
   mkdir -p "$LOCAL_D1_DIR"
   node_modules/.bin/wrangler d1 migrations apply ai-nour-phase1-dev --local --persist-to "$LOCAL_D1_DIR" --force
   ```

3. Only after a test key and spend window are approved, create ignored file `ai-nour/.dev.vars.device-test` with mode `0600`, containing **only** the owner-approved, non-production `GEMINI_API_KEY`. Use a secure editor; never place it in a command argument, shell history, browser, screenshot, or report. The file is covered by `.gitignore` (`.dev.vars.*`). Do not add Google, Resend, OAuth, CRM, Calendar, or admin secrets.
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
     --var PRIVACY_DELETION_ENABLED:false --var PRIVACY_RETENTION_POLICY_APPROVED:false \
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

- Production receptionist behavior is a set of independent checks: `PRODUCTION_RECEPTIONIST_ACTIVATION_ENABLED`, explicit least-privilege `PRODUCTION_RECEPTIONIST_CAPABILITIES`, each D1 feature flag, and the relevant environment switch (`ENABLE_CRM_WRITES`, `EMAIL_SEND_ENABLED`, Calendar authorization, etc.). A D1 flag alone must not activate production behavior. Privacy deletion additionally requires `PRIVACY_DELETION_ENABLED`, `PRIVACY_RETENTION_POLICY_APPROVED`, the `privacy_deletion` capability, and an approved D1 schedule. Keep each capability default-off until separately authorized.
- The checked-in production config keeps CRM writes, Calendar attendee invitations, Sheet sync, and email sending off. The recorded public voice-gateway state predates this candidate and is not changed or re-authorized here; verify the live state read-only before any later operation. Do not infer it from this branch.
- For any future migration, confirm the accepted base/target SHA and exact migration files, take/verify the existing database backup, apply only after separate authorization, and use the established managed-D1 procedure. `0015` is additive; do not create an ad-hoc reverse migration. If a code release is rolled back, leave compatible additive tables in place unless a separately reviewed data-preserving repair is authorized.
- For a future deployment, record current Worker version and Pages deployment IDs immediately before release; use a clean, reviewed `main` SHA only after explicit authorization. Deploy a Worker compatible with the old client first, validate read-only behavior and gates, then Pages; monitor budget, leases, provider errors, uncertain operations, and external writes. Roll back to the recorded compatible Worker/Pages pair; do not erase usage, consent, or receptionist records to make rollback appear clean.
- No managed migration, merge, production flag change, account/DNS edit, credential installation, deployment, or rollback was performed for Phase 2.9.8.

## Owner approval checklist

- [ ] Confirm Google project split, exact OAuth scopes, Calendar ownership/ID, operating schedule, and verification/publishing plan.
- [ ] Confirm Resend Free/domain/sender/reply-to, administrator address, current DNS record review, webhook endpoint/events, and controlled-recipient procedure.
- [ ] Approve/revise the proposed CRM retention periods and separately approve legal text/effective dates and any consent-version change.
- [ ] Approve or lower the proposed US$2 real-provider window ceiling after independently verifying provider billing headroom; approve a separate owner-attended device window and TLS trust procedure.
- [ ] Approve a controlled Calendar test event and separately approve a one-message email test; neither is authorized by this checklist alone.
- [ ] Only after combined acceptance, decide production capability flags, managed migration, deployment, and rollback owner. Each requires its own explicit authorization.

**Nothing is checked by this handoff.** The candidate remains unmerged and undeployed; no Phase 3 work is authorized.
