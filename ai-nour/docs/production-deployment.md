# Nupa (formerly AI Nour) production deployment

Status (8 December 2026): **NOT READY for public Nupa/contact/booking release.** Worker `df16543c-695a-4fdd-8a98-2fbd5b7dea8a` is active at 100% traffic; health and the deployed v1.9 consent version are verified. Production remains private: `BETA_ACCESS_REQUIRED=true`, `PUBLIC_ACCESS=false`, `PUBLIC_CONTACT_ENABLED=false`, and `ENABLE_CRM_WRITES=false`. Voice is enabled behind that access gate. D1 migration `0017_google_oauth_handoff.sql` was applied after the owner authorized the rollout plan; OAuth handoff and multi-calendar availability remain disabled. Google remains External/Testing, replacement Operations credentials are not installed, and the actual refresh-token scopes/validity are unknown. Receptionist inquiry, availability, booking, change, Calendar-write, and transactional-email D1 flags remain off by default. The only production receptionist capability is `transactional_email`; the scheduled email path has passed one controlled queue delivery test, but normal visitor transactional email is still gated by its D1 flag. See [`../../docs/phase-2.9-v1.9-release-readiness.md`](../../docs/phase-2.9-v1.9-release-readiness.md) and [`oauth-production-readiness.md`](oauth-production-readiness.md).

> Historical deployment snapshots and test results below are preserved as dated evidence. For current access, integration and release status, use the 8 December 2026 status above.

> **Release-readiness checkpoint — 2026-12-07:** Published Privacy/Terms pages show v1.9 and browser/Worker source use consent `2026-12-06-v1.9`. Cloudflare reports active Worker version `4fd31f53` (6 December 2026, 19:15:28 UTC), but its code view did not expose readable deployed source, so deployed consent enforcement remains unverified. The dashboard currently shows `BETA_ACCESS_REQUIRED=true`, `PUBLIC_ACCESS=false`, and `EMAIL_SEND_ENABLED=false`; these differ from older deployment notes below. The owner confirms desktop/mobile acceptance, Canadian privacy-counsel/French review approval, Gemini billing/headroom, Cloudflare tier, and secure OAuth credential preparation; these are owner-confirmed and not independently reverified in this record. Replacement OAuth credentials remain uninstalled. See [`../../docs/phase-2.9-v1.9-release-readiness.md`](../../docs/phase-2.9-v1.9-release-readiness.md).

> **Pre-activation deployment snapshot — 2026-11-30 22:04 UTC:** Worker `994d1d09-6f42-4933-881d-b2953aaa797a` was deployed from the approved source with `$2/day` and `$15/UTC-calendar-month` caps, `VOICE_GATEWAY_ENABLED=false`, and D1 `live_enabled=false`. Health and `/api/meta` passed; the gateway was unavailable; corpus hash was `991a8caa2c31c51e` (108 chunks). Wrangler reported all D1 migrations applied. At that snapshot the ledger had 388 cost rows, `$12.165315` lifetime/November and `$2.950552` for Nov 30; no active leases, activations, or held reservations. The daily cap was exceeded until the Dec 1 UTC reset.

> **Post-reset gate check — 2026-12-01 00:05 UTC:** UTC reset confirmed. Production health/D1 are healthy; `/api/meta` still reports `voiceGateway=false` and `live_enabled=false`. Read-only D1: 388 cost rows, `$12.165315` lifetime, `$0` Dec 1 spend and `$0` December spend; no held reservations, active direct leases, or active gateway activations. Checked-in Wrangler caps remain `$2/day` and `$15/UTC-calendar-month`, and the `GEMINI_API_KEY` binding name exists (value not read). Cloudflare Free status and Google Gemini auto-reload status could not be confirmed: the required read-only Aside check failed because its OpenCode Go monthly usage limit was reached. Accordingly no paid provider smoke, config change, deployment, or D1 flag update was made; voice remains disabled. Resume only after the owner or a working authorized Aside session confirms Cloudflare is Free and Gemini auto-reload is off.

> **Public activation follow-up — 2026-12-01 00:21 UTC:** The scheduled activation automation fired and prompted its target session, but it did not enable production: live health remains good and `/api/meta` reports `voiceGateway=false`, `live_enabled=false`. D1 remains unchanged at 388 cost rows, `$12.165315` lifetime, `$0` current UTC day/month, zero held reservations and zero active direct/gateway leases. The readonly Aside retry could not run because the alternate model was unavailable; Cloudflare plan, Gemini auto-reload and current Gemini availability therefore remain unconfirmed. No provider call, D1 write, Worker/Pages deployment or UI change was made. Public voice activation and microphone restoration remain pending the billing/provider gate.

> **Public activation and verification — 2026-12-01 01:13 UTC:** The owner confirmed Cloudflare Free, prepaid Gemini credits available, and automatic reload off; no credit purchase or billing/plan change was made. Before the provider-backed public text smoke, D1 showed 388 cost rows, `$12.165315` lifetime spend, `$0` Dec 1/day and December spend, and no holds or active leases. The anonymous public text request returned `READY` (HTTP 200; 7,594 input tokens, 1 output token; `$0.002282`). Worker `348a5e0a-0bce-4ea7-97c2-daf892eb457a` was deployed at 00:57:38 UTC with only the approved `VOICE_GATEWAY_ENABLED=true` config change; D1 `live_enabled` remained false during deployment. At 01:00:34 UTC, D1 `live_enabled` was changed to true and an append-only `admin_audit` row was written (`cloudflare-wrangler-oauth`, `flags.update`). Health/D1 are healthy. A fresh server-issued anonymous owner sees `/api/meta` with `voiceGateway=true`, `live_enabled=true`, Gemini 3.8 Live/Sadachbia, and 600,000 ms remaining; `/api/live/token` returns 503. Current source caps and limits are unchanged. Final D1 reconciliation: 389 cost rows, `$12.167597` lifetime, `$0.002282` Dec 1/day and December spend; zero held text/live reservations, zero unsettled gateway activations, and zero active direct leases. No voice ticket/session or additional provider-backed voice request was started.
>
> **Acceptance limitation:** The inspected browser profile reports microphone permission `denied` and has no persisted Nupa consent state. No browser permission was requested or changed, and no consent or permission bypass was used. The microphone control’s rendered visibility, physical microphone capture, Sadachbia playback, voice restart and continuity remain unverified. Continue physical voice acceptance only after the owner restores microphone permission and completes the normal on-site consent flow.

## 1. Current access state and live endpoints

| Surface | URL |
| --- | --- |
| Portfolio | https://nourchkair.com |
| Public Nupa entry | https://nourchkair.com/ |
| Worker API | https://api.nourchkair.com |
| Health | https://api.nourchkair.com/api/health |
| Local admin | http://127.0.0.1:8791 |

The portfolio is public, but the Nupa API is **not public**. Beta access is required, and the public Nupa, standalone Contact API, CRM writes, and booking actions are not open to visitors. Once access is deliberately opened, Nupa's 18+ Terms/Privacy consent remains mandatory; Contact uses its separate purpose-specific processing authorization.

## 2. Nupa access and safety controls

- Current Worker gates: `PUBLIC_ACCESS=false`, `BETA_ACCESS_REQUIRED=true`, `PUBLIC_CONTACT_ENABLED=false`.
- `VOICE_GATEWAY_ENABLED=true` and D1 `live_enabled=true`, but voice remains behind the private-beta access gate.
- D1 `assistant_enabled=true`, `text_enabled=true`, and `prototype_enabled=true`; `google_writes_enabled=false`. Receptionist flags are absent and therefore default to false, including inquiries, availability, booking, changes, and transactional email.
- Legacy beta keys and tester records remain in D1; beta access is still required in the current configuration.
- When Nupa is opened, the current consent records age 18+, Terms and Privacy acceptance before processing. Voice separately requires microphone permission. Contact submission has its own purpose-specific authorization and does not rely on Nupa consent.
- Anonymous owner credentials are server-issued; per-visitor and global API/chat/Live/tool limits, concurrent voice leases, spending caps, tool allowlists and the admin bearer-token boundary remain in force.
- Cloudflare Free edge rate limiting is active: rule **Nupa API edge rate limit**, hostname `api.nourchkair.com`, path starts with `/api/`, excluding `/api/health`; **30 requests per 10 seconds per IP**, action **Block** for 10 seconds. Cloudflare Free provides one rate limiting rule; managed WAF rules are a paid-plan feature, so application validation and the free rule provide the edge layer.

## 3. Cloudflare resources

| Resource | Value |
| --- | --- |
| Worker | `ai-nour-production` |
| Worker version | `df16543c-695a-4fdd-8a98-2fbd5b7dea8a` (100% traffic, 8 December 2026) |
| Custom domain | `api.nourchkair.com` |
| D1 database | `ai-nour-production` |
| D1 ID | `a1fa8975-2a79-4b56-b96e-ecf814eeaa02` |
| D1 region | ENAM |
| Pages project | `nourchkair` |
| Latest Pages deployment | `c65f2041-b1d8-4759-86dc-bc32247f1019` / `https://c65f2041.nourchkair.pages.dev` (source `37445d2`) |

Development and production are isolated: local D1, local Worker, and local admin remain separate from the production D1 and Worker.

### Worker secrets

Secret names currently installed in Cloudflare Workers (values are not read or reproduced here):

`ADMIN_TOKEN`, `BACKUP_ENCRYPTION_KEY`, `GEMINI_API_KEY`, `GOOGLE_BACKUP_FOLDER_ID`, `GOOGLE_CALENDAR_ID`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CRM_SPREADSHEET_ID`, `GOOGLE_KNOWLEDGE_FOLDER_ID`, `GOOGLE_REFRESH_TOKEN`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`.

For scheduling, `GOOGLE_CALENDAR_ID` remains the calendar where Nupa creates and manages appointments. The optional non-secret Worker variable `GOOGLE_CALENDAR_AVAILABILITY_IDS` is a comma-separated list of calendar IDs to check for conflicts; it defaults to `GOOGLE_CALENDAR_ID` when unset. It is now set to both owner-approved calendar IDs in `wrangler.production.toml`; this source configuration does not change the currently deployed Worker until an approved deployment. On 7 December 2026, the owner shared the Horizon2 Operations calendar with `nourchkair@gmail.com` using exactly **See only free/busy (hide details)** (`freeBusyReader`); the permission was confirmed in both accounts' Calendar settings. This verifies the calendar sharing permission, not the Worker's existing OAuth token scopes or live FreeBusy behavior. Ensure the OAuth token has the required FreeBusy scope; FreeBusy fails closed if any calendar cannot be checked.

Production uses `EMAIL_SEND_ENABLED=true`, with production activation limited to `transactional_email`. Visitor email still requires the off-by-default D1 receptionist email flag. The single protected queue test was marked delivered; it does not establish visitor email readiness. Resend secret values were not inspected. No permanent Google, Gemini or admin credential is sent to the browser. The anonymous owner bearer token is server-issued and stored in browser `localStorage` by design; D1 stores only its hash.

### OAuth callback work (not enabled)

The Worker source has a production-only Operations callback and local handoff CLI; the OAuth handoff and multi-calendar availability variables remain `false`. Migration `0017` is applied in production, but `GOOGLE_OAUTH_HANDOFF_SECRET` and `GOOGLE_OAUTH_OPERATOR_TOKEN` are not installed. The current Google Cloud console still shows External/Testing and the approved four Data Access scopes. The Operations callback URI is registered, but the replacement Operations client credentials have not been installed and the current Worker refresh token's validity/scopes remain unknown. Do not enable handoff, Google writes, or booking until the owner credentials are safely installed, owner reauthorization completes, exact granted scopes are verified, and Calendar smoke tests pass. Admin authentication remains local/private and uses its separate Admin OAuth client, not the Operations client.

## 3b. Conversational V2

- Live voice: **Sadachbia** deployed and verified. `LIVE_VOICE` remains the single configuration switch; presentation architecture is unchanged.
- Persona: source defaults and the production `persona_instruction` both define Nupa. The production persona is 3,986 characters, has one identity paragraph, and preserves the existing character, grounding and conversation instructions.
- Live grounding: foundational portfolio context plus `searchPortfolio`, `getProjectDossier`, `getProjectStep`, `getJourneyChapter` and `getCurrentView`.
- Visitor profile: inferred per session and persisted in D1 session state.
- Presentation controls: start, step, pause, resume and end; manual navigation cancels the presentation.
- Dynamic page context: compact `[Context — silent]` deltas while Live is active; the full system instruction is not re-sent.
- Web research: **removed**. There is no `webResearch` tool, Google Search grounding, research endpoint, configuration flag, provider method, admin control or dependency. Neither text nor voice can initiate external search.
- Scope: the system prompt keeps Nupa portfolio-focused, allows relevant business/technical reasoning, and redirects unrelated requests naturally without inventing Nour facts.
- V2 evidence: `docs/ai-nour-v2-conversational.md` and `results/v2-*`.

## 3c. Legal pages, consent and voice policy

- The current published bilingual legal pages are version 1.9, effective 7 December 2026. Worker `df16543c-695a-4fdd-8a98-2fbd5b7dea8a` enforces consent `2026-12-06-v1.9` against both current policy versions.
- Nupa requires one combined **18+ eligibility and Terms/Privacy acceptance** before processing. There is no separate age checkbox, date-of-birth collection, identity check or age pop-up. The portfolio remains available to everyone without accepting the AI terms.
- Separate microphone consent is requested per tab. Contact and appointment workflows retain contextual consent checks.
- Historical deployments used consent `2026-11-27-v1.4`; this is superseded by the verified v1.9 Worker release.
- Live sessions default to **600 seconds** (10 minutes), with a **$0.30** reservation and a 15-minute hold. Current production config caps are **$2.00 per day** and **$15.00 per UTC calendar month**. Sadachbia is the configured voice. Production limits are **20 daily token mints**, **8 Live attempts per client / 16 global per 10 minutes**, **2 concurrent usable tokens / 1 active session per owner**. Explicit end retains the full reservation and the concurrency lease until the provider token expires; measured reconciliation applies only after provider expiry.
- Voice errors distinguish daily budget (local reset time), cumulative exhaustion, microphone permission, missing device, rate limit, disabled voice, provider failure, network failure and session expiry. No raw provider or financial details are shown.
- Data/retention audit: `docs/legal-data-audit.md`.

## 3d. Nupa identity release (deployed)

- Visitor-facing identity is **Nupa — Nour's Unique Portfolio Assistant**, an independent AI-powered portfolio guide operated by Nour Chkair. It is not Nour and never impersonates him.
- Historical live deployment record: legal version **1.4** and consent **`2026-11-27-v1.4`**; the current active Worker `4fd31f53` has not been verified for its consent constant.
- Historical access setting: public access was recorded as enabled. The current Cloudflare dashboard instead shows `BETA_ACCESS_REQUIRED=true`, `PUBLIC_ACCESS=false`; no change was made.
- Worker `f5e81237-f8e1-41a1-9b7b-151225d05381` and Pages deployment `848ef7e8-13bf-4682-9c72-45abb73f2367` (source `b1de5b2`) are live.
- The live daily spending cap is **$5.00**; the cumulative cap is **$12.00**.
- D1 `0006_nupa_persona.sql` was applied; it was a no-op against the custom persona. The reviewed persona migration set the production instruction to 3,986 characters.
- Internal identifiers are intentionally unchanged: `ai-nour/`, `ainour:*`, `/api/*`, Worker/D1 names, environment variables, secrets, OAuth clients, Drive folder names and the `ainour_beta_` key prefix.

## 4. Administration

The production-connected admin is local-only:

```bash
cd ai-nour
npm run admin:production
```

Open `http://127.0.0.1:8791` and sign in with the allowlisted Google account. The server binds to `127.0.0.1`, uses a signed HttpOnly session, and proxies to `https://api.nourchkair.com` with the production admin bearer token held in `ai-nour/.dev.vars.production` (mode `600`, gitignored).

Routine operations available without Cloudflare:

- Manage legacy beta keys (not required for public access).
- Enable/disable assistant, text, Live, prototype, and Google writes.
- Lower daily/cumulative caps and change Live duration.
- Edit personality and publish knowledge overrides.
- Inspect conversations, CRM, email queue, audit, cost, and ops events.
- Run the idempotent D1 → Google Sheet sync.

## 5. External writes and email

- `google_writes_enabled=false`
- `ENABLE_CRM_WRITES=false`
- `PUBLIC_CONTACT_ENABLED=false`; public inquiry and booking intake remain disabled.
- `EMAIL_SEND_ENABLED=true`, but production capability is limited to `transactional_email` and the D1 `receptionist_transactional_emails_enabled` flag is absent/default false. One owner-only queue test was accepted and marked delivered; visitor transactional sends remain gated.
- `CALENDAR_INVITES_ENABLED=false` and `CRM_SHEETS_SYNC_ENABLED=false`.
- The Resend secret names are installed; their values were not inspected. Scheduled queue processing is enabled only for the approved transactional-email capability. Reminders, recovery, owner notifications, activity summaries and CRM writes remain disabled.

CRM inquiry/appointment creation is disabled by production gates. Google writes and Calendar booking have not been enabled for the public release. Source tests cover synthetic booking/change/cancel behavior, but production API-level FreeBusy and Calendar smoke tests have not been run with the replacement OAuth credentials.

### Standalone Contact entry points (deployed; not activated)

- Contact’s booking and message forms use the existing receptionist controller and CRM service. They do not create a second inquiry/appointment schema or require the Nupa chat panel.
- The public, origin-checked `/api/contact/*` routes have their own `PUBLIC_CONTACT_ENABLED` gate, currently `false` in production. Contact forms show a concise purpose-specific privacy notice beside submission; the submission action authorizes only handling that inquiry or booking. It does not ask Contact visitors to accept Nupa’s 18+ or AI-exploration consent, and it cannot authorize Nupa conversations.
- Production Contact and booking require public contact access, CRM writes, the D1 inquiry/availability/booking/change controls, production capabilities (`inquiries`, `availability`, `booking`, `calendar_writes`), and verified Google Calendar credentials and permissions. These remain off until OAuth and Calendar acceptance pass.
- The production Worker is deployed with these routes, but no public Contact/CRM/Calendar gate has been enabled.

## 5a. Public release blockers

Do not open public access or Contact/booking until all of the following are complete:

1. Securely install the rotated Nupa Operations client credentials and temporary OAuth operator/handoff secrets; complete owner reauthorization and verify the exact four scopes. The owner must make the Google consent decision. Disable handoff after the one-time transfer.
2. Confirm the Worker can refresh the new token and run read-only FreeBusy against both configured calendars. Run synthetic create, reschedule, cancellation, and reconciliation checks on the approved booking calendar; verify no duplicate events or attendee invitations.
3. In an isolated test environment, verify public voice, v1.9 consent, English/French inquiry capture, purpose-specific authorization, D1 writes, booking changes, and Resend confirmations. Use reserved synthetic identities and `example.invalid` email addresses; do not use real visitor data.
4. Review rate limiting, spend caps, monitoring, incident and deletion workflow, backup/restore, and final rollback procedure. Current source has no automated backup schedule; do not promise one until a secure backup path and restore test are approved.
5. Only after the preceding checks pass, activate the agreed capabilities/flags and then open `PUBLIC_ACCESS`, `BETA_ACCESS_REQUIRED`, `PUBLIC_CONTACT_ENABLED`, and `ENABLE_CRM_WRITES`. Keep Sheets sync and Calendar attendee invitations off unless explicitly added to launch scope.

## 6. Monitoring

- `GET https://api.nourchkair.com/api/health`
- Admin **Overview**, **Usage & cost**, **CRM**, **Audit**
- D1 `ops_events`, `cost_events`, `admin_audit`
- Live reservations, text spend reservations, and `live_unreported`/`text_unreported` settlements
- No paid observability service

## 7. Spending

Production ledger before the paid-tier verification calls:

- Cumulative: **$2.342721 USD** (read at report time)
- Today: **$1.445858 USD** (read at report time)
- Paid text test: **+$0.000717** internal estimate at the rates then configured
- Paid Live tests: **+$0.250000** from two reservations settled at the old full-reservation policy
- Current internal estimate after the limits/voice smoke: **$3.300000 USD today / $7.714763 cumulative**. Breakdown: **$1.510270** measured Live token usage, **$5.221263** conservative unreported Live settlement, **$0.983230** text/other. Daily remaining: **$1.700000**; cumulative remaining: **$4.285237**. The newest voice smoke settled the full **$0.30** early-end reservation while confirming Sadachbia availability. Direct voice-audit API spend is outside this ledger (~$0.41 estimated total).
- Current ledger after the token-optimization production smoke (29 November 2026): **$3.900000 today / $8.314763 cumulative**. Daily remaining: **$1.100000**; cumulative remaining: **$3.685237**. Breakdown: **$5.766668** conservative unreported Live settlement, **$1.564865** measured Live usage, **$0.931422** carryover, **$0.051719** text/other, **$0.000089** summaries. The smoke settled the full **$0.30** reservation; reported token usage was **$0.009757**. No held Live/text reservations. One retained lease remains until the provider token expires by policy.
- Current ledger after the later personal acceptance sessions (29 November 2026): **$4.800000 today / $9.214763 cumulative**. Daily remaining: **$0.200000**; cumulative remaining: **$2.785237**. No active leases, held Live reservations or held text reservations.
- Current ledger after the bounded-restart production validation (30 November 2026): **$1.207472 today / $10.422235 cumulative**. Daily remaining: **$3.792528**; cumulative remaining: **$1.577765**. Four Live tokens were settled at the full **$0.30** reservation; reported Live usage was **$0.028245**, conservative unreported **$1.171755**, text/other **$0.007472**. Held Live **0**, held text **0**, daily mints **4/20**. One replacement lease remains until **06:03:05 UTC** and two continuity tokens count toward capacity until **06:02:44–06:03:05 UTC**, by design. Full record: `results/nupa-bounded-restart-production-validation.md`.
- Current ledger after the confirmed-speech production smoke (30 November 2026): **$1.807472 today / $11.022235 cumulative**. Daily remaining: **$3.192528**; cumulative remaining: **$0.977765**. The smoke token settled at the full **$0.30** reservation; reported usage **$0.005349**, conservative unreported **$0.294651**. Held Live **0**, held text **0**, daily mints **6/20**. One retained lease remains until **07:37:37 UTC**, by design; physical acceptance should wait for that expiry or use a separate owner/browser profile. Evidence: `results/nupa-gate-production-smoke.json`.
- Current ledger after the pronunciation checks (30 November 2026): **$2.407472 today / $11.622235 cumulative**. Daily remaining: **$2.592528**; cumulative remaining: **$0.377765**. Two short Live checks settled at **$0.30** each; reported usage **$0.006114** on the clean check, first check reported **$0**. Held Live **0**, held text **0**, daily mints **8/20**; two retained leases remain until their ten-minute windows expire. Evidence: `results/nupa-pronunciation-production.json`.
- **Google prepayment status (30 November 2026):** the owner replenished the Google project. Production text returned **200**, and four Live sessions connected, answered, restarted and settled successfully. No credits were purchased by the implementation and no billing settings were changed. The exact AI Studio balance remains user-provided and is not API-readable.
- Held reservations: **$0**
- Daily cap: **$5.00 USD** (live); cumulative cap **$12.00 USD**
- Cumulative cap: **$12.00 USD**
- Live default: **600 seconds / $0.30 reservation**; 900-second reservation hold. Explicit end retains the lease until token expiry.
- Fixed monthly infrastructure: **$0**
- Gemini billing: **reportedly Paid Tier 1** under the funded Portfolio Nour project; real paid text and Live calls succeeded
- Funding reported by Nour: CA$14.05 eligible credits, CA$8.00 purchased credits, $10 USD/month Google AI Pro developer credits, automatic reload disabled

These are internal token-based estimates, not confirmed Google invoices. The Gemini API key cannot read the project, billing tier, credit balance or invoices, so those figures remain user-provided. Text requests hold a $0.02 atomic reservation while in flight. Live holds an atomic session reservation; each reported turn is charged at actual token-estimated usage, capped by the reservation remainder, and `/api/live/end` releases the hold. A session that ends with no reported usage is charged the reservation conservatively; an expired unreported reservation is settled to the unreserved remainder. The old Live code charged the full $0.125 reservation instead of reported token usage, so the ledger overstates the two paid Live tests; the token-level estimate for the first test is $0.006611, not $0.125. The ledger is intentionally left intact as a conservative audit record.

### Voice audit and refinement (deployed)

- Report: `results/nupa-voice-audit.md`
- Sample index: `results/audio-samples/index.html`
- Prompt proposal: `results/nupa-voice-prompt-proposal.md`
- Main finding: the flat/robotic impression came primarily from the voice choice and the long scripted opening, with 3.8 Live itself less micro-expressive than 2.5 Native. Playback preserves the raw Gemini prosody.
- Deployed: `Sadachbia`, a short natural opening, a structured Live prompt and the audio pipeline changes.
- Refinement validation: `results/nupa-voice-refinement.md` / `results/audio-samples/refinement.html`.
- Production check passed: natural intro, no capability recital, voice state listening, no console errors. Direct refinement API spend is separate (~$0.10 estimated).

**Deployment timing:** the latest internal ledger snapshot is $1.390509 today / $3.983230 cumulative, with $3.016770 cumulative remaining; AI is available.

### Temporary testing mode (28 November 2026)

- `MAX_LIVE_TOKENS_PER_DAY=0` means unlimited daily Live sessions.
- `LIVE_RATE_LIMIT=0` and `GLOBAL_LIVE_RATE_LIMIT=0` mean unlimited Live attempts.
- `MAX_CONCURRENT_LIVE_SESSIONS=20` and `MAX_LIVE_SESSIONS_PER_OWNER=20` reduce cooldown blocking for testing.
- The $3 daily / $7 cumulative spending caps remain active.
- Incident fixed in `b46d76ba-f80d-4599-b73e-b867451eb182`: the first unlimited-rate deployment scoped the `rate` variable too narrowly, causing a 500 after token minting. Orphaned token holds and leases were cleared; a fresh token mint returned 200 with Sadachbia.
- Re-enable finite counts after testing.

### Immersive presentation upgrade (deployed)

- Deployed Live duration: **600 seconds**; admin maximum 600. Migration `0009_live_session_600.sql` sets the D1 control.
- Reservation: **$0.30** at 600s (`$0.03/min`), 15-minute hold; caps remain $3 daily / $7 cumulative.
- Gemini audio-only Live sessions support up to **15 minutes**; this release caps Nupa at 10 minutes. No provider resumption is implemented; provider-initiated disconnects are handled by ending the client session and retaining the server lease until token expiry.
- Explicit end and `pagehide` settle the reservation but retain the concurrency lease until the provider token expires. The lease is not released early because closing the browser does not revoke the ephemeral provider token. The 600-second token and 15-minute reservation hold bound the wait.
- Frontend: bottom presentation bar removed; all active-session controls consolidated into the Nupa pill (mute, pause/resume, end).
- Context awareness: selection, hover, click, focus, scroll, zoom and recent interactions are aggregated and sent through the silent `sendContextUpdate` channel; no screenshot/desktop capture.
- Presentation: adaptive depth, frontend-managed autonomous progression after each segment's audio finishes, deterministic workflow-node highlighting, text-range quote highlighting and existing zoom/trace/spotlight tools.
- Local validation: `results/nupa-immersive-local-validation.json`, `results/nupa-immersive-10m-token.json`, `results/nupa-immersive-walkthrough.json`.
- Production smoke: 600-second token, `$0.30` reservation, Sadachbia, retained lease, unified pill and privacy copy verified 28 November 2026.

### Contextual intelligence and adaptive visuals (deployed 29 November 2026)

- Source: commit `3da19a6`. Worker `75007f5d-28da-4061-927b-84b9c8222372`; Pages `a955e64d-9d94-4df4-8fd4-f9e080040f75`.
- No D1 migration or schema change. `live_session_seconds=600`, the $3 daily / $7 cumulative caps, 20 concurrent / 20 per owner limits, public access, consent `2026-11-27-v1.4` and `ENABLE_CRM_WRITES=false` remain in place.
- Context: selections outrank older clicks, hovers and presentation context; new selections and route changes send an immediate silent context update, even while Nupa is speaking; manual navigation ends the stale presentation.
- Visuals: the frontend selects a per-node plan using node role and connections (selection, spotlight, highlight, zoom, comparison, connection trace); panel focus centers and slightly enlarges the relevant panel; workflow steps use the real `expandElement` node selection and detail tooltip; the final view fit-to-flow highlights all nine nodes and ten connections.
- Narration: the 6.5-second opening heuristic is removed; the problem/solution and contribution segments transfer at playback-completion boundaries. Tool calls are rejected mid-speech and knowledge/query tools are available only at segment boundaries; interruption restores the full tool set.
- Production smoke: 600-second token, `$0.30` reservation, `gemini-3.8-live`, Sadachbia; explicit end retained the concurrency lease; a real spoken turn answered “Tell me about Nour and his experience.”; unified pill active, no bottom bar, route preserved.
- Report: `results/nupa-context-visual-upgrade.md`; evidence: `results/nupa-context-intelligence.json`, `results/nupa-visual-intelligence.json`, `results/nupa-immersive-presentation.json`, `results/nupa-immersive-production-validation.json`.
- Known acceptance item: the exact short “How about this?” interruption during autonomous progression remains timing-sensitive; real-device microphone barge-in remains manual.

### Reliability/reconciliation release (deployed 29 November 2026)

- Panel focus was rebuilt locally after personal acceptance testing showed overlapping panels, clipped content and misaligned text highlights. The old code transformed the target fragment instead of its owning panel and did not flatten 3D ancestors or reflow highlights during the transition.
- The local fix focuses the owning `.pw-window`/card, flattens ancestor perspective/3D transforms, dims unrelated panels, promotes the focused panel, and refreshes text highlights every frame during the transition. It restores the original panel rectangle and clears all focus state.
- Stale Live callbacks were also guarded with session generations and a start guard, so an old close/expiry callback cannot tear down a replacement session.
- Spending reconciliation now uses measured usage after the provider token has expired. **Early end while the token is still usable retains/charges the full reservation**, preventing a manipulated client from releasing a reservation and continuing to use the token. Microphone permission is acquired before token minting, so a denied microphone creates no token or charge. A second held token for the same session is rejected.
- Live lifecycle diagnostics now log sanitized WebSocket close codes/reasons, provider/init/microphone errors, token expiry, explicit end, replacement races, activity and settlement decisions. No audio, transcripts, prompts or credentials are logged.
- Contextual selection updates now identify the latest selection as the primary referent for “this/that” and are flushed before visitor speech. The corrected visible-selection suite is 8/8; the previous 4/5 run selected a hidden flow node.
- At the reliability deployment, cumulative ledger was **$7.414763** with **$1.085237** remaining; daily was **$3.000000**, exhausted; no held Live/text reservations and two retained leases. Both earlier smoke sessions settled the full **$0.30** early-end reservation. The subsequent limits/voice smoke moved the ledger to **$3.300000 today / $7.714763 cumulative** with **$1.70 daily / $4.285237 cumulative** remaining.
- The approved limits were raised to **$5.00 daily / $12.00 cumulative**. Historical ledger and all other settings were preserved. Voice, personality, explanation depth, 600-second sessions and D1 schema were unchanged. Historical ledger rows were preserved.
- Report: `results/nupa-acceptance-investigation.md` and `results/nupa-reliability-reconciliation.md`; evidence: `results/nupa-acceptance-investigation.json`, `results/nupa-reliability-reconciliation.json`; screenshots: `results/nupa-focus-*.png`.
- Further production voice testing requires owner approval for a ledger/cap decision because the cumulative allowance cannot cover another Live reservation.

### Live token optimization (deployed 29 November 2026)

- The Live TPM spike was caused by the non-selection context-update path re-sending the full system instruction and grounding (`~21,909` chars, `~5,478` tokens) on hovers, scrolls and route changes. At 30 updates/minute that is `~164,340` input TPM, matching AI Studio's reported `165,500` peak.
- Local changes now send compact, deduplicated silent context deltas (`~124-253` chars), never re-send the system instruction, enable supported `contextWindowCompression` (`32k` trigger / `16k` target), compact tool responses, and trim continuation prompts.
- A rolling 60-second input-TPM monitor uses per-turn prompt-token reports. At token minting every session receives a fixed ceiling derived from the global concurrency cap: with two sessions allowed, each gets `64,800` soft / `72,000` hard, so the total ceiling is `144,000` TPM. This prevents older sessions from retaining larger thresholds when another visitor joins.
- Real provider validation: one 598-second session completed the **9/9** workflow presentation with a conservative peak of **62,775 input TPM** (58.2% below the Tier 1 limit), max context `14,976` tokens, no soft/hard pressure and no quota close.
- A later rerun hit a transient provider `1011` “service currently unavailable” at 96.5 seconds. One bounded recovery worked; the presentation stayed paused because the test harness did not resume it. No quota close occurred.
- Validation: **101/101** unit, **285/285** portfolio, **79/79** legal, **8/8** context, **24/24** presentation, **5/5** node selection, **24/24** public controls.
- **Deployed** on Worker `c3960ca4-4b33-4ddd-9b07-e3158adab882` and Pages `c65f2041-b1d8-4759-86dc-bc32247f1019` (source `37445d2`). Production smoke: **6/6** (voice connection, Voice/SMS recognition, compact context updates, dynamic spotlight transition, AI pointer movement, clean termination). Context updates measured **197** and **189** chars; token budget `activeLiveSessions=1`; socket close **1000**; no quota close. Report: `results/nupa-live-token-optimization.md`; production evidence: `results/nupa-production-token-smoke.json`, `results/nupa-production-token-smoke-1440.png`; architecture: `ai-nour/docs/live-token-optimization.md`.

### Phase 1 API destination, concurrency security and bounded restarts (deployed 30 November 2026)

- `ainour-api` is allowlisted: local development may use local HTTP origins; production may only use `https://api.nourchkair.com`. Credentialed, non-HTTP(S), suffix-spoofed and arbitrary external overrides fall back to the built-in API origin, so session credentials cannot be sent to an attacker-controlled host.
- Production Live limits are **2 concurrent usable tokens / 1 active session per owner**. The global cap is based on the fixed per-session TPM ceiling: every session gets **64,800 soft / 72,000 hard**, so two sessions total at most **144,000 TPM** (6,000 below Tier 1). This removes the join-order advantage where an earlier session kept a larger threshold.
- Immediate restart uses a bounded replacement token: the same conversation session may replace its active lease, while every unexpired `held` or `reconciled` token counts toward global capacity. The old token is not revoked or financially released; its `$0.30` reservation remains settled. With global concurrency 2, one immediate replacement is allowed; further replacements are capacity-limited until the oldest token expires. A different session for the same owner is still blocked while the retained lease exists.
- Production Live rate limits are **8 per client / 16 global per 10 minutes**, with the existing Cloudflare edge limit of 30 requests/10s/IP. Daily Live-token cap: **20**. Caps remain **$5 daily / $12 cumulative**; reservation remains **$0.30**.
- Local validation: **8/8** API destination, **6/6** termination reports, **4/4** recovery, **7/7** restart functional checks, **2/2** replacement-token payload checks, **110/110** unit, **295/295** portfolio, **79/79** legal, **24/24** public controls, **9/9** portfolio-with-no-credits.
- Production validation: **15/16** full smoke checks; the one failure was a harness state-isolation issue that passed when rerun in a fresh session. A separate continuity run revalidated text-before-voice, immediate restart, an explicit follow-up, Gemini 3.8 Live/Sadachbia and the fixed token budget. Four `$0.30` reservations settled across both runs; the third immediate restart in the full smoke was capacity-limited, and all explicit sockets closed **1000**. Details: `results/nupa-bounded-restart-production-validation.md`, `results/nupa-production-final-smoke.json`, `results/nupa-production-continuity.json`.
- **Deployed** on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278` (source `1ac55c0`). Evidence: `results/nupa-api-destination-security.json`, `results/nupa-live-concurrency-security.json`, `results/nupa-restart-smoke-local.json`, `results/nupa-recovery-smoke-local.json`, `results/nupa-termination-reports-local.json`, `results/nupa-portfolio-no-credits.json`.

### Voice interruption correction (deployed 30 November 2026)

- The single 20 ms `>500` RMS trigger is replaced by `src/ai-nour/speech-gate.js`: adaptive noise floor, 80 ms idle / 200 ms playback confirmation, modulation check, playback-aware thresholds, provider VAD confirmation and one idempotent interruption path.
- Provider activity now normalizes `ACTIVITY_START`/`ACTIVITY_END` and `VAD_SIGNAL_TYPE_SOS`/`EOS` in addition to legacy `START_OF_SPEECH`/`END_OF_SPEECH`.
- `audioStreamEnd` is sent only after a confirmed local speech segment ends, once per segment.
- Synthetic validation: **13/13** gate unit tests, full unit suite **123/123**; **0/4** false interruptions for isolated spike, 40 ms click, steady background and playback leakage (previous single-block detector: **4/4**); genuine local **68 ms**, playback **195 ms**, provider-confirmed **22 ms**. Full report and physical acceptance plan: `results/nupa-speech-gate-local.md`.
- Production smoke: **8/8** on source `c263491`; a 40 ms synthetic speaker/click spike during narration did not confirm an interruption or cancel playback; model/voice, microphone-settings delivery, session connection and clean end all passed. Evidence: `results/nupa-gate-production-smoke.json`.
- **Deployed** on Worker `1138dc88-4b07-4866-8986-71f51b98f8d4` and Pages `5507861e-1bb3-4540-b211-eeb2192e230d` (source `c263491`). Physical MacBook speakers/microphone/headphones acceptance remains with the owner.

### Pronunciation guidance (deployed 30 November 2026)

- `ai-nour/src/sessions/pronunciation.js` is the centralized dictionary for Live and text prompts.
- **Nour Chkair** is spoken **“Nour Chkèr”** with French è, one continuous “shkèr”; never “Chk-eye-er” or separate “ai” sounds.
- **B.R.A.I.N.** is spoken as the English word **“brain”**, never B-R-A-I-N.
- Safiy, H2Ops, H2Ops Brain and MPN Capital Markets guidance preserved.
- Written portfolio, text-chat and knowledge-base names remain canonical.
- Validation: dictionary/prompt tests included in the **127/127** unit suite; portfolio **295/295**; legal **79/79**.
- Production token instruction delivery verified. A short Sadachbia session produced a **2.26 s** clean audio sample; acoustic segmentation shows the surname utterance ends before the pause with no additional “eye-er” syllable, and B.R.A.I.N. is one continuous word burst, not letter names. Audio: `results/nupa-pronunciation-sadachbia.wav`; report: `results/nupa-pronunciation-production.md`.
- **Deployed** on Worker `fc7b2210-3086-4d7e-b1de-38658fd541f0` (source `9d6f248`); Pages unchanged at `5507861e-1bb3-4540-b211-eeb2192e230d` (source `c263491`).
- Remaining: the Live output transcript is ASR of the spoken demonstration and may spell the name phonetically; exact perceptual French è quality still needs the owner’s listening.

### Final desktop UI refinements (deployed 30 November 2026)

- Removed automatic panel centering, panel dimming/blur and `ai-focus-*` transforms. Panels remain stationary, visible and interactive; workflow zoom/trace remain.
- Replaced rectangular spotlight outlines with direct surface glow on the existing panel/node geometry. Text emphasis is now a borderless translucent background.
- Split microphone and chat activation: microphone shows a standalone consent modal and starts voice without opening chat; text button opens chat.
- Text failure root cause: Google Gemini prepayment credits depleted (provider HTTP 402 for text; Live 1011). The client now shows a specific message and treats prepayment depletion as non-retryable.
- Local validation: **11/11** UI refinement, **24/24** presentation, **5/5** node selection, **110/110** unit, **295/295** portfolio, **79/79** legal, **24/24** public controls. Text/voice independence: **6/6**, including text during an active Live call.
- Production validation: panels retained identical position/size with **0px** outline and native box-shadow glow; text emphasis had **0px** border and no shadow; microphone activation opened the consent gate without chat; chat activation remained independent. Screenshot: `results/nupa-production-final-smoke-1440.png`.
- **Deployed** on Worker `0df1509a-451a-44a0-b85a-5dbc8b431e8b` and Pages `c42bef2f-4883-4760-ab83-7740b74e5278` (source `1ac55c0`). Report: `results/nupa-ui-refinement-local.md`; diagnosis: `results/nupa-text-chat-diagnosis.md`; screenshots: `results/nupa-panel-glow-1440.png`, `results/nupa-node-pointer-1440.png`.

### Voice reliability fix (deployed 29 November 2026)

- Production incident: Gemini closed a Live WebSocket with **1011** and “You exceeded your current quota, please check your plan and billing details.” This was provider quota/billing, not CORS and not an internal cap.
- CORS for deployment-specific `*.nourchkair.pages.dev` preview origins is fixed locally. The custom domain already had CORS headers.
- Live sends are now gated by socket state so audio/context cannot be written through a closing or closed WebSocket.
- Diagnostic delivery retries once, and high-frequency context/selection diagnostics are throttled.
- Transient abnormal closes get one bounded recovery attempt; quota closes do not auto-retry and show a clear text-chat message.
- Validation: 101/101 unit, 285/285 portfolio, 79/79 legal, 24/24 presentation, 8/8 context, local preview CORS/diagnostic delivery, transient recovery and quota no-retry; production diagnostic delivery and compact context updates verified 29 November 2026.
- Deployed with source `37445d2` on Worker `c3960ca4-4b33-4ddd-9b07-e3158adab882` and Pages `c65f2041-b1d8-4759-86dc-bc32247f1019`.
- Dynamic narration cues, an AI pointer, hover-precision improvements and manual-navigation context clearing are included and deployed.
- Report: `results/nupa-voice-reliability-fix.md` and `results/nupa-dynamic-context-reliability.md`; evidence: `results/nupa-voice-reliability-diagnostics.json`, `results/nupa-dynamic-context-reliability.json`.

### Voice refinement implementation (deployed)

- Configured voice: `Sadachbia` through `LIVE_VOICE`; deployed and verified in production.
- Opening: removed the live/interactive/personalized capability recital; natural one-sentence intro plus one genuine question.
- Live prompt: structured into core identity/policies, conversational personality, voice delivery, portfolio knowledge, visitor context, presentation/tool use and pronunciation. Compact live grounding (~8.5k chars) with retrieval tools for details.
- Audio: AudioWorklet microphone resampler with a windowed-sinc anti-alias filter; filtered ScriptProcessor fallback; provider-rate parsing; adaptive playback lead; gain fades; AudioContext resume and device-change handling.
- Validation: `results/nupa-voice-refinement.md`, `results/nupa-voice-refinement.json`, `results/audio-samples/refinement.html`.
- Deployed on 28 November 2026; no model switch, no budget change.

**Rate review (27 November 2026):** `gemini-3.8-live` matches Google's published paid rates: $0.75 text input, $3.00 audio input, $12.00 audio output per 1M tokens. The `gemini-flash-lite-latest` alias is not documented on Google's pricing page. Google publishes $0.10/$0.40 for 2.5 Flash-Lite, $0.25/$1.50 for 3.1 Flash-Lite and $0.30/$2.50 for 3.5 Flash-Lite. The application now uses the highest current Flash-Lite rates ($0.30 input/$2.50 output) as a conservative ceiling, so the internal ledger may overstate text cost if the alias resolves to an older generation. Review these rates whenever the alias changes or a pinned model is adopted.

**Hard-limit limitation:** the application enforces reservations and caps before and during requests, but it cannot guarantee Google's final billed amount. Provider-side pricing changes, rounding, failed/abandoned requests, retries, model routing, and billing lag can produce a difference between the internal ledger and the Google invoice. The caps are a best-effort application control, not a provider-enforced hard budget.

## 8. Emergency shutdown

1. Admin → Controls → set `assistant_enabled=false`.
2. Verify https://api.nourchkair.com/api/meta reports `assistant_enabled:false`.
3. New sessions return 503 until restored.
4. Restore `assistant_enabled=true`.

This was tested in production, including recovery.

## 9. Rollback

- Current Worker version: `fc7b2210-3086-4d7e-b1de-38658fd541f0` (pronunciation guidance, source `9d6f248`)
- Previous Worker: `027c4549-04f6-4abd-b597-fc257fe81d3c` (pronunciation guidance first version, source `bfd9915`)
- Previous stable Worker: `1138dc88-4b07-4866-8986-71f51b98f8d4` (confirmed-speech interruption gate, source `c263491`)
- Previous Worker: `0df1509a-451a-44a0-b85a-5dbc8b431e8b` (bounded immediate restart, API destination allowlist, desktop UI, source `1ac55c0`)
- Previous Worker: `c3960ca4-4b33-4ddd-9b07-e3158adab882` (token optimization, all reliability/dynamic fixes, source `37445d2`)
- Previous Worker: `21140bf7-c2f0-48a6-84eb-cda1969a5c6f` ($5 daily / $12 cumulative, source `53382a3`)
- Previous Worker: `59f9b91a-26fe-42bd-9107-a8ca49c162a6` (reliability/reconciliation, source `95500bd`)
- Previous Worker: `75007f5d-28da-4061-927b-84b9c8222372` (contextual intelligence, adaptive visuals, source `3da19a6`)
- Previous Worker: `acb0f2cd-9ffe-4cc9-9674-16b4e1ea4e7f` (10-minute Live sessions, retained concurrency leases)
- Previous Worker: `7258a8c9-480f-4028-9d67-b0e6ad503719` (temporary testing limits, token-mint regression)
- Previous Worker: `c9870564-3991-4015-a927-4b9f3bb0d7c5` (temporary unlimited daily Live tokens)
- Previous Worker: `29667f8f-6d37-491c-b8ba-fbc9f9496040` (Sadachbia + voice refinement)
- Previous Worker: `00fb071e-77f7-4192-a46e-d09b9fd796fe` (Iapetus, voice-tour onboarding)
- Previous Nupa Worker: `f5e81237-f8e1-41a1-9b7b-151225d05381` (live public access, $3 daily cap)
- Previous Nupa Worker: `78ea8cea-d0b3-4a6e-a523-29d0f386806c` (v1.4 first public release, $1 daily cap)
- Previous Nupa Worker: `07a45644-d9e4-4157-a9b4-b80439a51c6a` (v1.4 first deploy, same static release)
- Previous Nupa Worker: `f5e81237-f8e1-41a1-9b7b-151225d05381` (public access, $3 daily cap)
- Previous Nupa Worker: `28bcef6b-4260-495e-94bc-4fc7e90d203a` (private-beta mode, $3 daily cap)
- Previous Nupa Worker: `bffabd0f-d1ca-4663-a897-b42ea9e7b08c` (Nupa V3, $1 daily cap)
- Previous production Worker: `5821d4e0-ebc1-496e-b853-6d0d58dd1cc5` (Iapetus voice release)
- Previous legal/voice release: `6df5e7b6-e447-49f9-804c-5ba6ab114719`
- Previous V2 Worker: `6dfcd430-e175-4f70-842a-076516c921bb`
- Previous pre-V2 Worker: `5596ba7b-c4a9-4256-8eea-aa46dd9f4735`
- Static/legal rollback: current Pages deployment `5507861e-1bb3-4540-b211-eeb2192e230d` (source `c263491`); previous Pages deployment `c42bef2f-4883-4760-ab83-7740b74e5278` (source `1ac55c0`); previous `c65f2041-b1d8-4759-86dc-bc32247f1019` (source `37445d2`); previous `bb65d9dd-53a4-4c1c-b6bc-4935b8b87456` (source `95500bd`); the previous contextual/visual build is `a955e64d-9d94-4df4-8fd4-f9e080040f75` (source `3da19a6`); the previous 10-minute build is `10de271b-baee-40eb-98e6-e29c92285c4f` (source `60dd1a7`). Pages `848ef7e8-13bf-4682-9c72-45abb73f2367` (source `b1de5b2`) is the last v1.3 public build, and `d84f8883-dce2-4c6a-a55b-10815b6f6979` (source `39b29ac`) is an earlier v1.4 deployment.
- This release made no D1 migration or schema change. Rolling back the Worker and Pages together does not require touching D1; keep `live_session_seconds=600` and the $5 / $12 caps.
- Persona rollback: the pre-release persona (3,606 chars, SHA-256 `40070f3c6118bee8b67e0a3e05c3300083da05ce150d7d0008c023066fcae160`) is saved in `ai-nour/.wrangler/nupa-release-rollback-20261127/persona-before.txt`; restore it with `PATCH /api/admin/persona`.
- D1 `0006_nupa_persona.sql` is data-only and was a no-op against the custom persona; no reverse schema migration is required.
- Daily cap: the release uses `DAILY_SPEND_CAP_USD_MICROS = "5000000"`. After deployment, PATCH `/api/admin/limits` with `dailyCapUsdMicros: 5000000` if a lower stored control exists. Cumulative cap remains $12.00.
- Worker rollback command (revert pronunciation guidance): `cd ai-nour && npx wrangler rollback 1138dc88-4b07-4866-8986-71f51b98f8d4 --config wrangler.production.toml --name ai-nour-production -m "Rollback pronunciation guidance" -y`.
- Pages unchanged by this pronunciation update: `5507861e-1bb3-4540-b211-eeb2192e230d` (source `c263491`). No Pages rollback is needed for the pronunciation prompt.
- Safe notes: rolling back the Worker does not revert the production `persona_instruction` control; restore it separately if a full conversational rollback is intended. Full details are in `ai-nour/.wrangler/nupa-release-rollback-20261127/ROLLBACK.md`.
- Do **not** roll back to `f2841548-3f7f-46f9-8d5a-d784ef9b2f6b`; that temporary version enabled CRM writes.

```bash
cd ai-nour
npx wrangler rollback 5596ba7b-c4a9-4256-8eea-aa46dd9f4735 --config wrangler.production.toml
```

For the static site, redeploy the prior commit with `npm run deploy` from the repository root. D1 migrations are additive; do not delete production records during a rollback.

## 9b. v1.4 backward compatibility and rollback

**Backward compatibility**

- Migrations `0007` and `0008` are additive; they create `spend_reservations` and `live_session_leases` without changing or deleting existing rows.
- The previous Worker ignores the new tables, so a Worker-only rollback is schema-safe.
- Pre-existing browser-generated owner tokens remain accepted; `POST /api/owner` is the new server-issued path.
- The deployed client already sends `reservationId` on Live turns. Older clients that do not call `/api/live/end` still work; their leases expire with the Gemini token.
- Consent v1.4 requires re-acceptance. Do not roll the Worker back to v1.3 while serving the v1.4 client: the mismatch causes a consent loop. Roll back Worker and Pages together.
- Daily cap: the effective cap is `min(config, stored control)`, so the $1 config takes effect even if D1 still stores $3. A stored $3 control does not raise the cap.

**Rollback**

1. Record the new Worker version and Pages deployment ID.
2. Deploy the previous Pages build (`848ef7e8-13bf-4682-9c72-45abb73f2367`, source `b1de5b2`) or redeploy the prior static commit.
3. Roll back the Worker to `f5e81237-f8e1-41a1-9b7b-151225d05381` with `npx wrangler rollback`.
4. Keep D1 migrations `0007`/`0008`; do not drop the new tables. The old Worker ignores them.
5. Restore legal/consent v1.3 only as part of the same Worker+Pages rollback.
6. Re-run production preflight against the rolled-back release; expect the prior daily cap and v1.3 consent.

## 10. Deployment commands

```bash
# 1. D1 first (additive; 0007 adds text spend reservations, 0008 adds active voice-session leases, 0009 sets the 600-second Live control)
cd ai-nour
npx wrangler d1 migrations apply ai-nour-production --remote --config wrangler.production.toml

# 2. Worker (requires the new tables)
npx wrangler deploy --config wrangler.production.toml

# 3. Optional persona audit (portfolio scope rules are enforced in code and do not require a stored-persona migration)
node scripts/migrate-persona-nupa.mjs

# 4. Static portfolio (legal v1.4 + consent UI)
cd ..
npm run deploy
```

## 11. Validation evidence

| Check | Result | Evidence |
| --- | --- | --- |
| Production health/D1 | 16/16 preflight | `results/production-preflight.json` |
| Text + Live voice + navigation | 12/12 | `results/production-smoke.json` |
| Local admin → production Worker | 9/9 | `results/production-admin-connectivity.json` |
| Emergency shutdown + Live limits | updated test prepared | `results/production-safety.json` (rerun after deployment) |
| Production D1 → Google Sheet | 11/11 | `results/production-crm-sheet-sync.json` |
| Production Calendar/Meet | 13/13 | `results/production-crm-google.json` |
| Final restricted state | 8/8 | `results/production-final-state.json` |
| Legal validator (v1.1 production release) | 46/46 | `npm run validate:legal` |
| Nupa legal validator (v1.4 paid/public) | 79/79 | `npm run validate:legal` |
| Portfolio validator | 295/295 | `npm run validate` |
| Nupa unit tests | 110/110 | `ai-nour && npm test` |
| Adaptive visual/context release (local) | passed | `results/nupa-context-visual-upgrade.md` |
| Context scenarios (corrected visible selection) | 8/8 | `results/nupa-context-real-selection.json` |
| Focus regression browser checks (local) | 24/24 | `results/nupa-immersive-presentation.json` |
| Real workflow-node selection (local) | 5/5 | `results/nupa-node-selection.json` |
| Visible/rapid contextual selection (local) | 8/8 | `results/nupa-context-real-selection.json` |
| Production token/voice smoke (reliability release) | passed | `results/nupa-reliability-production-validation.json` |
| Production $5/$12 cap increase + voice availability | passed | `results/nupa-cap-increase-production-validation.json` |
| Reconciliation unit tests | 88/88 | `ai-nour && npm test` |
| Reliability/reconciliation release | deployed/smoke-tested | `results/nupa-reliability-reconciliation.md` |
| Token optimization production smoke | 6/6 | `results/nupa-production-token-smoke.json` |
| Final UI refinement browser checks (local) | 11/11 | `results/nupa-ui-refinement-local.json` |
| API destination allowlist (local) | 8/8 | `results/nupa-api-destination-security.json` |
| Live concurrency/lease validation (local) | 5/5 | `results/nupa-live-concurrency-security.json` |
| Portfolio with Gemini credits depleted (local) | 9/9 | `results/nupa-portfolio-no-credits.json` |
| Immediate restart provider smoke (local) | 7/7 + 2/2 payload | `results/nupa-restart-smoke-local.json` |
| Unexpected-close recovery (local) | 4/4 | `results/nupa-recovery-smoke-local.json` |
| Client termination/reservation/capacity (local) | 6/6 | `results/nupa-termination-reports-local.json` |
| Bounded restart architecture | documented | `results/nupa-restart-architecture.md` |
| Production bounded-restart smoke | 15/16* | `results/nupa-production-final-smoke.json` |
| Production fresh-session text check | 1/1 | `results/nupa-production-text-check.json` |
| Production explicit continuity follow-up | 10/10 | `results/nupa-production-continuity.json` |
| Production capacity/financial settlement | 4 tokens, 4 × $0.30 | `results/nupa-bounded-restart-production-validation.json` |
| Voice interruption gate (local synthetic) | 13/13 unit; 0/4 false | `results/nupa-speech-gate-local.json` |
| Voice interruption gate (production) | 8/8 | `results/nupa-gate-production-smoke.json` |
| Pronunciation dictionary/prompt tests | 127/127 full unit suite | `ai-nour/tests/pronunciation.test.mjs` |
| Production pronunciation instruction + audio | passed | `results/nupa-pronunciation-production.json` |
| Voice/text independence (local) | 6/6 | `results/nupa-text-voice-local.json` |
| Text failure root cause | Gemini prepayment depleted | `results/nupa-text-chat-diagnosis.md` |
| Production compact context updates | 197 / 189 chars | `results/nupa-production-token-smoke.json` |
| Production Voice Agent vs SMS recognition | 2/2 | `results/nupa-production-token-smoke.json` |
| Production dynamic spotlight + AI pointer | 2/2 | `results/nupa-production-token-smoke-1440.png` |
| Voice refinement local Live e2e | passed | `results/nupa-voice-local-e2e.json` |
| Voice refinement interruption | passed | `results/nupa-voice-local-interruption.json` |
| Production voice refinement check | passed | `results/nupa-voice-production-validation.json` |
| Local 10-minute token/reservation | passed | `results/nupa-immersive-10m-token.json` |
| Local immersive presentation controls | 21/21 | `results/nupa-immersive-presentation.json` |
| Local selection/autonomous/pill validation | passed | `results/nupa-immersive-local-validation.json` |
| Local full autonomous presentation | passed to natural end | `results/nupa-immersive-walkthrough.json` |
| Public-beta controls (local public Worker) | 24/24 | `results/public-controls-tests.json` |
| Paid-tier production text | passed | `results/paid-tier-text.json` (if retained) |
| Paid-tier production Live voice | passed | `results/paid-tier-live.json` |
| Gemini-enforced Live token reuse/expiry | 4/4 | `results/live-token-restrictions.json` |
| Cloudflare Free edge rate limit | active | `Nupa API edge rate limit`, 30 req/10s/IP, Block 10s |
| Nupa opening browser (local mock) | 22/22 | `results/nupa-v3-opening-browser.json` |
| Nupa presentation browser (local mock) | 22/22 | `results/nupa-v3-presentation-browser.json` |
| Nupa identity in text, EN/FR (local mock) | 2/2 | `results/nupa-v3-chat.json` |
| Production Nupa static/legal | 6/6 | `results/nupa-production-static.json` |
| Production public API/no-key access, $3 cap, paid text | 7/7 | `results/nupa-production-public-api.json` |
| Production AI-unavailable portfolio browsing | 4/4 | `results/nupa-production-ai-unavailable.json` |
| Cloudflare Free edge rate limit | 30x200 then 10x429 | `results/cloudflare-edge-rate-limit.json` |
| Production public preflight | 17/17 | `results/nupa-production-public-preflight.json` |
| Production opening cards and consent (previous flow) | 12/12 | `results/nupa-production-intro.json` |
| Production opening + voice-tour panel | 5/5 | `results/nupa-production-opening.json` |
| Production dynamic voice tour entry | 5/5 | `results/nupa-production-dynamic-tour.json` |
| Production Explore-from-project → home + About nav | 6/6 | `results/nupa-production-home-about.json` |
| Production model chooses dynamic direction after visitor intent | passed | `results/nupa-dynamic-tour-intent.json` |
| Public default entry and no-key conversation | 4/4 | `results/nupa-production-public-default.json` |
| Production Nupa API/identity | 21/21 | `results/nupa-production-api.json` |
| Production Nupa browser | 16/17 | `results/nupa-production-browser.json` |
| Production Nupa visual layer | 6/6 | `results/nupa-production-visual.json` |
| Production admin startup | 1/1 | `results/nupa-production-admin.json` |
| Production Live voice identity/authority | 6/6 | `results/nupa-production-live-verification.json` |
| Production Live voice presentation tools | passed | `results/nupa-production-live.json` |
| Consolidated production evidence (previous release) | see record | `results/nupa-production-validation.json` |
| Consent integration | 12/12 | `results/consent-tests.json` |
| Live budget at 5 minutes | 9/9 | `results/live-budget-tests.json` |
| Secret scan (current tree) | 7 credential patterns, 0 hits | `results/nupa-validation.json` |

\* The full bounded-restart smoke reported 15/16. The failed text-before check ran on a restored prior session before the panel hydrated; the isolated fresh-session text check passed 1/1, and the targeted continuity run passed text-before, immediate restart and the explicit follow-up 10/10. The full smoke's continuity assertion was also invalid because its synthetic microphone stream was stopped between sessions; the targeted run rebuilt the stream. Full record: `results/nupa-bounded-restart-production-validation.md`.

Production Nupa checks were run against `https://nourchkair.com/` and `https://api.nourchkair.com` in public mode. The browser run passed 16/17; the one failed assertion expected a highlight/cursor within a fixed observation window of a non-deterministic real-model presentation turn. The separate production visual test verified highlighting, cursor, spotlight, workflow tracing and cleanup at 6/6. Real production Live sessions with Iapetus verified English and French identity, opinion/authority disclosures, audio generation and presentation tool calls. Real-device microphone, Bluetooth and iOS testing remain manual.

## 12. Remaining manual action

**Google OAuth durability.** The last recorded refresh-token check (27 November 2026) reported `refresh_token_expires_in` of about **565,769 seconds (~6.55 days)** because the OAuth app was External/Testing. Current refresh-token validity is unverified; publishing/verification requires separate approval and OAuth-console changes and is not part of this release.

**Graceful degradation is in place:** Nupa text, Live voice, portfolio, consent, anonymous ownership, rate limits and spending controls do **not** use the Google OAuth token. If authorization expires, only CRM/Calendar/Drive integration endpoints fail closed with an `IntegrationError`; Gmail is not integrated, and Resend is the sole transactional email provider. External writes and Resend remain gated off until separately approved. No AI request, portfolio route or spending control depends on Google authorization. The admin status reports the OAuth mode and this limitation. Reauthorize with the local helper when durability is addressed; no automatic retry queue or destructive fallback is used.

The published legal URLs are set in the OAuth branding page: `https://nourchkair.com/privacy/` and `https://nourchkair.com/terms/`. Review `docs/oauth-production-readiness.md` and `docs/phase-2.9.3-google-calendar-scheduling.md` for the current four-scope source request; `documents.readonly` and `calendar.calendarlist.readonly` were removed by owner direction, and Google Cloud Data Access was updated/reloaded to verify the four scopes. The latest recorded runtime scope artifact lacks the Calendar FreeBusy scope now required by the application; do not enable Calendar scheduling until the token is reauthorized with approved scopes and the approved Worker deployment includes the configured `GOOGLE_CALENDAR_AVAILABILITY_IDS`.

A production OAuth callback route is not implemented. Reauthorization uses the local helper and then updates the Worker secret; routine Nupa administration does not require Cloudflare access.

**Public access is enabled with server-issued anonymous ownership, per-visitor and global rate limits, concurrent voice limits, atomic spending reservations and a $5 daily / $12 cumulative approved cap. Gemini is on the reported Paid Tier 1; real text and Live calls succeeded. Actual invoices and remaining credits are not available through the API key. Nupa remains an experimental AI service: do not submit personal, sensitive, confidential or third-party information.**
