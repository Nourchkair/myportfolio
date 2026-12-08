# Production OAuth — Phase 4 approval and configuration package

Historical status (7 December 2026): **Use the existing Google Cloud project `ai-nour` for production. At that checkpoint, the protected Operations OAuth callback and local one-time handoff were implemented in source and covered by tests, but were not deployed; migration `0017` was not applied to production. The app remains External/Testing. Console branding is now Nupa, the exact Operations redirect is registered, and separate Operations/Admin clients were created. By owner direction, the source OAuth request omits `documents.readonly` and `calendar.calendarlist.readonly`; Google Cloud Data Access was updated and reloaded to verify that it matches the four source scopes. Gmail scopes remain removed; Gmail API is enabled but unused. No verification was submitted and the app was not published. The two newly created client secrets appeared in the Console tool transcript unexpectedly; the owner reports that both have been rotated. Exposed values must not be used.**

**Earlier 8 December checkpoint — superseded below:** Worker `df16543c-695a-4fdd-8a98-2fbd5b7dea8a` was active with OAuth handoff and multi-calendar availability disabled; migration `0017` was pending at that checkpoint.

**Earlier 8 December release checkpoint — superseded by the credential setup checkpoint below:** At the owner's direction, D1 migration `0017_google_oauth_handoff.sql` was applied to `ai-nour-production`; Wrangler reported no pending migrations and the handoff table existed. The handoff remained disabled. At that checkpoint replacement Operations credentials were not installed. A read-only Google Cloud Console check reconfirmed External/Testing, showed verification is not required while Testing, and confirmed the four approved Data Access scopes (`spreadsheets`, `calendar.events`, `calendar.events.freebusy`, `drive.file`) and the exact Operations callback.

**Credential setup checkpoint (8 December 2026):** The owner installed the rotated Operations client credentials in Worker Secrets. The old Worker admin token was rotated and synchronized to the gitignored local `ai-nour/.dev.vars.production` file (mode `0600`); a new OAuth operator token and handoff-encryption secret were also generated and installed. Worker `8594dd86-842e-4f70-89fa-025359bec191` is active at 100%, health is good, and the local OAuth CLI loads its private operator credentials. A read-only Google integration check returned `GOOGLE_AUTH_REQUIRED` for the existing refresh token, so owner reauthorization is required. The callback remains disabled (`405` on a no-parameter request); no public, CRM, Calendar-write, or booking gates changed. Secret values were not displayed or recorded.

**Public-verification preflight (8 December 2026):** A read-only Google Auth Platform check confirmed Branding currently shows app name `Nupa`, support/developer contact `nourchkair@gmail.com`, homepage `https://nourchkair.com`, privacy `https://nourchkair.com/privacy/`, terms `https://nourchkair.com/terms/`, and authorized domain `nourchkair.com`; the app remains External/Testing with one listed test user. Search Console initially denied access to the `nourchkair.com` domain property for both signed-in accounts (`nourchkair@gmail.com` and `nourchkair@horizon2operations.com`). The owner then completed manual DNS TXT verification through Cloudflare and reports that Search Console confirmed domain ownership; the verification value is not recorded. Production email delivery is enabled, while read-only production checks confirmed all visitor-facing receptionist email, inquiry, booking, and Google-write flags remain false. The owner reports that counsel reviewed and approved the current English/French disclosures against these email settings and the planned four-scope Google OAuth use, with no policy edits requested; this is owner-reported and no counsel correspondence was reviewed. No OAuth submission, publishing, contact, CRM, or booking gates were changed.

The factual counsel-review record is in [`../../docs/oauth-email-counsel-review.md`](../../docs/oauth-email-counsel-review.md). The owner reports approval of the current disclosures; the note is not legal advice and no policy wording was changed.

**Google UI verification-flow correction (8 December 2026):** Read-only inspection found no **Verify Branding** action while the OAuth app is in Testing; Verification Center explicitly says verification is not required in Testing. Google's current guidance makes brand verification applicable to an External app in Published status. Moving to **Audience → Publish app** first would make the OAuth app available to any Google account while it is unverified, with Google warnings and a 100-user cap. This OAuth publishing status is separate from Nupa's Worker access settings. No OAuth publishing status change was made; obtain explicit owner approval before publishing the OAuth app to unlock verification. Public Nupa access does not depend on OAuth publishing.

**Limited public chat/voice rollout (8 December 2026, later):** At the owner's direction, production Worker configuration now has `PUBLIC_ACCESS=true` and `BETA_ACCESS_REQUIRED=false`. Worker version `e311d802-6d18-40aa-9dac-ce04a0380905` is active at 100%. Read-only checks returned HTTP 200 for health and public metadata without an access key; an authenticated production status check confirmed the access settings. Contact, inquiry, availability, booking, appointment changes, visitor transactional email, CRM/Sheets writes, Calendar invitations, Google writes, multi-calendar availability, and OAuth handoff remain off. OAuth remains External/Testing; the existing Operations refresh token still requires owner reauthorization. This is a limited Nupa chat/voice release, not full booking/contact readiness. No real production chat or voice session was sent as a smoke test after rollout.

**Public Contact/booking and v2.1 retention release (8 December 2026, latest):** At the owner’s direction, public Contact/inquiry intake, availability, booking and appointment changes, Google Calendar writes, Google writes, and Sheets sync are enabled. Production Worker `e87879d2-a84e-4933-ae6a-13cd231f261e` is active at 100% and enforces consent `2026-12-08-v2.1`; bilingual Terms and Privacy v2.1 are published on the custom domain, with latest Pages deployment `c038e122.nourchkair.pages.dev`. The earlier `21d064bb` deployment first published v2.1; the latest deployment also corrects the homepage's client-side beta gate. Live browser QA confirmed Nupa opens without a private-beta key and reaches its ready state. The Operations OAuth grant passes a production refresh/scope check for the four approved scopes (`spreadsheets`, `calendar.events`, `calendar.events.freebusy`, `drive.file`), and multi-calendar FreeBusy passed for both configured calendars. A synthetic Sheet was created/read/cleaned up; a no-guest Calendar Meet event was created, verified, rescheduled, and cancelled. Temporary synthetic-write gates were closed and redeployed after the smoke test. A daily aggregate activity summary to the owner is enabled at 09:00 America/Toronto; it contains aggregate counts/usage, not visitor details. OAuth remains External/Testing and the refresh token may expire after seven days; callback/handoff is disabled, and OAuth publishing/verification was not performed. Visitor transactional email, 24-hour/1-hour reminders, recovery, owner event notifications, and attendee invitations remain off pending counsel review of v2.1. The earlier owner-reported counsel approval was for v1.9 and the prior configuration; it does not establish approval of v2.1. Migration `0018` is applied; the 365/365/730/30-day schedule was explicitly approved in production D1 at 2026-12-08 14:54:54 UTC. As of the 15:00 UTC admin check, automatic retention was enabled for `nupa_database_only` and no cleanup run was recorded. See the latest release record in [`../../docs/phase-2.9-v1.9-release-readiness.md`](../../docs/phase-2.9-v1.9-release-readiness.md).

**Readiness record:** See [`../../docs/phase-2.9-v1.9-release-readiness.md`](../../docs/phase-2.9-v1.9-release-readiness.md) for the legal/provider review and the later 8 December production checkpoint. The owner confirms desktop/mobile acceptance, legal/French review, billing/headroom, and secure preparation of replacement credentials; these are owner-confirmed, not independently reverified here.

## Production status

- Production Worker: `https://api.nourchkair.com`
- Current Worker configuration enables public Contact/booking and Google operations; see the latest activation checkpoint above. Email features and attendee invitations remain separately gated.
- Sheets and Calendar were validated in production with synthetic records and cleaned up; the latest Meet-specific smoke test is recorded above.
- The current Operations token passed a production refresh/scope check on 8 December 2026. Because the OAuth app remains External/Testing, the grant may expire after seven days; successful current authorization does not guarantee durability.
- The source now includes a production-only callback at `/oauth/google/callback`, protected by hashed one-time state, PKCE, exact-host/redirect validation, exact granted-scope matching, encrypted D1 handoff, and atomic one-time retrieval through a local CLI. The callback page never displays a credential. The local scripts are `npm run google:oauth:start` and `npm run google:oauth:handoff`.
- The exact callback URI `https://api.nourchkair.com/oauth/google/callback` is registered on the Operations client and declared in `wrangler.production.toml`. Migration `0017` is applied, and the active Worker includes the callback dispatch; it remains deliberately disabled because `GOOGLE_OAUTH_HANDOFF_ENABLED=false` (a request to the path returns 405). Rotated Operations credentials, `GOOGLE_OAUTH_HANDOFF_SECRET`, `GOOGLE_OAUTH_OPERATOR_TOKEN`, and `ADMIN_TOKEN` are installed; values were not read back.
- The Google Console now has `Nupa Operations (Production)` (Web application, exact Operations redirect, AI-agent checkbox enabled) and `Nupa Admin (Production)` (Web application, no redirects, AI-agent checkbox off). Branding is Nupa and user support email is `nourchkair@gmail.com`; homepage, policies, domain and developer contact were left unchanged. The development client was not changed.
- **Credential incident:** the Console tool transcript unexpectedly included the two new client secret values. The owner reports that both have been rotated and the replacement Operations credentials are now installed in Worker Secrets. Do not use the exposed values. No values or client identifiers are recorded here.

**Historical next-action note (7 December 2026; superseded by later 8 December updates):** deployed-consent alignment was then unverified and migration `0017` was pending. Consent alignment is now verified, migration `0017` is applied, and replacement OAuth credentials are installed. Owner reauthorization and production Calendar tests have since passed. OAuth publishing/verification remains a separate optional decision; do not use the previously exposed secret values.

## 1. Current state

- Google Cloud project: `ai-nour` (selected for production; the separate `ai-nour-prod` project was not available in the project picker).
- OAuth app: External, **Testing**.
- The previously recorded Data Access set was `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, `drive.file`, `documents.readonly`, and `calendar.calendarlist.readonly`. On 7 December 2026 the owner directed removal of the Docs and CalendarList scopes. The source and Google Cloud Data Access now match at four scopes: `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, and `drive.file`; the Console list was reloaded and verified. The current production grant was authorized for the four scopes and passed a live refresh/scope check on 8 December.
- Console previously categorized `calendar.events`, `documents.readonly`, and `spreadsheets` as sensitive; `calendar.calendarlist.readonly`, `calendar.events.freebusy`, and `drive.file` as non-sensitive. The Worker has no Docs or CalendarList API consumer. Do not request those scopes or claim those features; synchronize and verify Google Cloud Data Access before any future consent or verification submission.
- The latest Data Access update removed only `gmail.send` and `gmail.compose`, then confirmed their absence after reloading. Other scopes and API enablement were left unchanged; Gmail API remains enabled but unused. An existing refresh token or previously issued grant may still carry old Gmail authorization until the token is replaced or the grant is revoked.
- Development redirects:
  - `http://127.0.0.1:8791/auth/google/callback` (admin login)
  - `http://localhost:8787/oauth/google/callback` (legacy local operational helper; not used by the new production callback)
- The prior local operational flow used a server-side `.dev.vars` file; no such credential file is present in this worktree, and credentials must never reach the browser.
- Admin login uses a separate OAuth flow with basic `openid`, `email`, `profile` scopes and a signed HttpOnly session cookie.
- Bilingual Terms and Privacy v2.1 are published at `https://nourchkair.com/privacy/` and `https://nourchkair.com/terms/`; production Worker `e87879d2-a84e-4933-ae6a-13cd231f261e` enforces consent `2026-12-08-v2.1`. Nupa users must accept the current production version before conversation; Contact uses separate versioned Privacy authorization. Nupa eligibility is 18+.

## 2. Separate the two authorizations

| Authorization | Purpose | OAuth client | Scopes | Token storage | User consent |
| --- | --- | --- | --- | --- | --- |
| **Operational Google data** | Read/write the approved CRM Sheet, check availability on configured Calendars, manage events on the configured booking Calendar, app-created Drive files/backups | `Nupa Operations (Production)` | `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, `drive.file` | Refresh token in Worker secret store; encrypted one-time D1 handoff before local retrieval | Nour authorizes once; no visitor Google login |
| **Administrator authentication** | Prove the administrator is Nour before opening the private dashboard | `Nupa Admin (Production)` (no production admin callback until a private hostname is approved) | `openid`, `email`, `profile` | Short-lived Google access token; signed admin session cookie | Nour signs in; email allowlist; 8-hour session |

Do not use the operational client for admin login, and do not give the admin client Sheets/Calendar/Drive scopes. Separate clients allow independent revocation and keep the public login surface minimal.

### Gmail

Do **not** request Gmail scopes for any Nupa environment. Resend is the sole transactional email provider. The Gmail draft adapter is disabled, and the Worker has no Gmail draft or send integration. Do not add Gmail scopes or enable a Gmail email path as part of OAuth verification.

## 3. Production Google Cloud configuration

Use the existing project **`ai-nour`** for production, as selected. Do not create or switch to `ai-nour-prod` for this release. Keep operational Google authorization and private-admin authentication on separate OAuth clients within `ai-nour`.

### Project and APIs

1. Confirm the production configuration remains in project `ai-nour`; the current project choice is settled.
2. Enable:
   - Google Sheets API
   - Google Calendar API
   - Google Drive API
   - Google Identity / OpenID Connect (for admin login)
3. Gmail API is currently enabled but unused. Do not request Gmail scopes or add Gmail API calls; no API enablement changes are part of this scope cleanup.
4. OAuth branding is now configured as `Nupa`, with user support email `nourchkair@gmail.com`. Keep the existing values:
   - Developer contact: Nour’s address
   - Homepage: `https://nourchkair.com`
   - Privacy policy: `https://nourchkair.com/privacy/`
   - Terms of service: `https://nourchkair.com/terms/`
   - Authorized domain: `nourchkair.com`
    - Logo: none uploaded; no logo change was requested.
5. The exact production redirect is registered on **Nupa Operations (Production)**:
   - `https://api.nourchkair.com/oauth/google/callback` (implemented in source, not deployed yet)
6. Do not add a redirect to **Nupa Admin (Production)** unless a private production Admin hostname and callback are approved. For local Admin sign-in, use only the existing development client redirect `http://127.0.0.1:8791/auth/google/callback`.
7. Keep localhost redirects out of production clients.

### Publishing and verification

1. **Current UI constraint:** while the External app is in Testing, Verification Center says verification is not required and no **Verify Branding** action is shown. Google's current brand-verification eligibility guidance says an External app must be **Published** for brand verification to apply.
2. **Owner decision required before changing status:** moving the OAuth app from Testing to Published makes it available to any Google account. Until brand and sensitive-scope verification finish, Google warns users that the app is unverified and applies a 100-user cap. This changes Google OAuth availability, but does not itself enable Nupa's Worker access, CRM, email, Calendar, booking, or OAuth-handoff gates. Do not click **Publish app** without the owner's explicit approval of this interim state.
3. If the owner approves that step, use **Audience → Publish app**. Then submit **Verify Branding** from Branding. A compliant result is usually automated and is valid for 7 days; publish the verified branding within that window.
4. After branding is published, request sensitive-scope data-access verification. Confirm Data Access still matches the owner-approved four-scope set. Provide truthful justifications for each sensitive permission, up to three relevant feature links, and any requested English demo video. Do not claim Docs, CalendarList, or Gmail access. Accurately distinguish currently disabled Sheets/booking/email features from intended operations.
5. Google says sensitive-scope review can take up to about 10 days; allow more time for follow-up questions. No Gmail restricted-scope security assessment is expected because Gmail is out of scope.
6. Only after data-access approval, enable the OAuth handoff for the owner's one-time consent, verify exact granted scopes, retrieve/install the refresh token securely, and disable handoff immediately afterward. A token issued while External/Testing is generally limited to 7 days.
7. Store the refresh token and client secret as Worker secrets. Never put them in the browser, repository, or CRM sheet.

### Testing-mode refresh-token issue

Google issues a **7-day refresh token** to an External app in Testing, unless the only scopes are basic identity scopes. This is why the current operational token needs weekly reauthorization.

Resolution for production:

- Publish the app and complete sensitive-scope verification, **or**
- Keep the prototype in Testing and accept weekly reauthorization (not acceptable for public operations), **or**
- Use an Internal app only if Nour operates through a Google Workspace organization that can own the app (not the current assumption).

Admin login uses only basic identity scopes and no refresh token, so its 7-day operational-token issue does not apply; it still needs a production-quality sign-in host and published brand for user trust.

## 4. Exact redirect URIs

| Purpose | Environment | URI | Status |
| --- | --- | --- | --- |
| Operational Google consent | Local | `http://localhost:8787/oauth/google/callback` | Legacy helper; development only, not used by the new production flow |
| Operational Google consent | Production | `https://api.nourchkair.com/oauth/google/callback` | Registered on Nupa Operations (Production); not live until approved deployment |
| Admin login | Local | `http://127.0.0.1:8791/auth/google/callback` | Existing and verified |
| Admin login | Production | `https://admin.nourchkair.com/auth/google/callback` | Conditional on approved private admin hostname |

A static Cloudflare Pages site cannot receive an OAuth code or hold a client secret. The production operational callback is served by Worker source but is not deployed. The admin callback is served by the private local admin server; a production Admin client must not reuse Operations credentials or scopes. The new production Admin client has no redirect URI until a private hostname and callback are explicitly approved.

## 5. Admin authentication and private hosting

Current private admin implementation:

- Binds only to `127.0.0.1`.
- Google OAuth with PKCE and state; email allowlist.
- Signed HttpOnly, SameSite=Lax session cookie with an 8-hour lifetime.
- Separate `ADMIN_TOKEN` bearer secret for Worker admin APIs; never sent to the browser.
- Admin sign-in uses a distinct client configuration (`ADMIN_GOOGLE_CLIENT_ID` and `ADMIN_GOOGLE_CLIENT_SECRET`). Production admin mode does not fall back to the Operations OAuth client. Keep the existing development client explicitly configured for localhost sign-in unless/until a private production Admin hostname and callback are approved.
- Logout revokes the session; “sign out all” rotates the in-memory session epoch.
- Reauthentication starts a fresh Google login with `prompt=login`.
- Cross-origin administrative mutations are rejected.
- CSP, frame denial, no-store, and referrer restrictions are set.
- Worker admin APIs require the bearer token server-side; missing authorization returns 401.
- The OAuth operator CLI reads `ADMIN_TOKEN` and `GOOGLE_OAUTH_OPERATOR_TOKEN` only from `ai-nour/.dev.vars.production`, requires that file to be owner-only, and is pinned to `https://api.nourchkair.com`. The handoff command writes the consumed refresh token to the gitignored mode-0600 file `.google-oauth-handoff.json`; it does not print or install the token. Do not run it until the callback is deployed, replacement client credentials are installed, and reauthorization is approved.

Production options, in order of preference:

1. **Keep admin local/private** behind a VPN or an approved private tunnel; no public admin hostname. This introduces no paid service.
2. If remote administration is required, use a private hostname with Cloudflare Access **only if** the user approves the exception to the no-Cloudflare-Access constraint. This is not currently implemented.
3. Do not expose the admin port publicly.

## 6. Google Workspace MCP policy

Current facts, checked 26 November 2026:

- Google Workspace MCP servers (Gmail, Drive, Docs, Sheets, Slides, Calendar, Chat, People) are generally available.
- OAuth clients calling Workspace MCP servers must be marked **“Use this client for an AI-powered agent”**.
- Sensitive actions use MCP form elicitation for human confirmation.
- Google’s Workspace AI Tools Addendum states that AI agents/harnesses must use Google MCP for Workspace access from **1 February 2027**.
- Google’s Gmail MCP server supports drafts, search/read, and labels; it does not expose an autonomous send tool.

Implication for Nupa:

- The current public deployment uses direct Workspace REST APIs for Sheets, Calendar, and Drive. That is acceptable before **1 February 2027**.
- A production launch that continues after that date needs either:
  1. A Google Workspace MCP migration for agent access, with an agentic OAuth client and human confirmation for sensitive actions; or
  2. A documented Google-approved architecture that is not classified as an agent accessing Workspace data.
- Resend avoids the Gmail send policy entirely. Do not add Gmail send to the autonomous path.
- This is a **post-February 2027 requirement** for continued agent access.

**Graceful degradation:** if the Testing-mode refresh token expires, Nupa chat, voice, portfolio, consent, ownership, rate limits and spending controls continue to work. Google-backed availability, booking/changes, and Sheets sync will fail closed or be unavailable until reauthorization; D1 inquiry storage is separate. Visitor email and attendee invitations remain gated. The admin status exposes OAuth health and mode.

## 7. Published privacy and terms

Published policy pages (updated 8 December 2026):

- `https://nourchkair.com/privacy/`
- `https://nourchkair.com/terms/`

The published English and French Privacy Policy and Terms pages show **version 2.1**, effective **8 December 2026**; production Worker `e87879d2-a84e-4933-ae6a-13cd231f261e` enforces consent `2026-12-08-v2.1`. The prior owner-reported Canadian counsel and qualified French review applied to v1.9 and the earlier configuration. Review of v2.1 is pending and is not inferred from that prior approval.

Operational facts reflected in the policies:

- The v2.1 policy states that sessions are configured to expire after seven inactive days (cleanup may be delayed); automatic D1 retention is active for inquiries/contact details after 365 days, appointments 365 days after completion/cancellation, consent evidence after 730 days, and local email records/delivery events after 30 days. Google/provider/inbox copies are outside this cleanup. No automated backup schedule is active.
- Resend delivery is configured. The daily aggregate owner summary is enabled at 09:00 Toronto time; visitor transactional email, appointment reminders, recovery, owner event notifications, and Calendar attendee invitations remain gated.
- Google API Services User Data Policy / Limited Use statement included.
- AI Studio showed **Pro / Tier 1 Prepay** under **Portfolio Nour**, while Google Cloud Billing previously listed project **AI Nour** as billing-disabled. The owner now confirms billing/headroom are good and directs marking them resolved; this is owner-attested and was not independently rechecked. Do not submit personal, sensitive, confidential or third-party information.
- Public Contact, booking, Calendar/Google writes, and Sheets sync are enabled. OAuth remains External/Testing. Automatic age-based deletion is active for Nupa D1 only.

## 7b. Google Console state — 7 December 2026 snapshot

- Project: `ai-nour`.
- The selected production project is `ai-nour`; do not create or switch to `ai-nour-prod` for this release.
- App name: `Nupa` (updated 7 December 2026).
- User support email: `nourchkair@gmail.com`.
- Homepage: `https://nourchkair.com`.
- Authorized domain: `nourchkair.com`.
- Privacy policy URL: `https://nourchkair.com/privacy/` — set 27 November 2026.
- Terms of service URL: `https://nourchkair.com/terms/` — set 27 November 2026.
- Publishing status: **Testing**; user type **External**; one test user (`nourchkair@gmail.com`), 100-user testing cap.
- Existing development client: `AI Nour - Development`; authorized redirect URIs remain local only:
  - `http://localhost:8787/oauth/google/callback`
  - `http://127.0.0.1:8791/auth/google/callback`
- New Operations client: `Nupa Operations (Production)`; Web application, no JavaScript origins, exact production callback registered, AI-agent checkbox enabled.
- New Admin client: `Nupa Admin (Production)`; Web application, no JavaScript origins or redirect URI, AI-agent checkbox off. It is not usable for Admin sign-in until an approved redirect is configured.
- The exact Operations redirect is registered in Google Console. Callback dispatch is deployed but disabled by `GOOGLE_OAUTH_HANDOFF_ENABLED=false`.

The latest verified Data Access update removed `gmail.send` and `gmail.compose`; the Gmail API remains enabled but unused. The previous six-scope list included the unused Docs and CalendarList scopes. The owner removed both from source, and Google Cloud Data Access now matches the four-scope source list. Production checks verified the authorized grant and FreeBusy against both configured calendar IDs. Nupa checks FreeBusy for `GOOGLE_CALENDAR_AVAILABILITY_IDS` and creates/manages appointments on `GOOGLE_CALENDAR_ID`; it does not list events or discover calendars dynamically. The Testing-mode grant may expire after seven days.

The production refresh/scope and multi-calendar FreeBusy checks passed on 8 December 2026. This confirms current operational authorization, not long-term token durability: External/Testing grants may expire after seven days, so monitor health and reauthorize if necessary.

**7 December manual-action snapshot — superseded by the 8 December status below:** the source requests four scopes, and the owner reports the exposed client secrets have been rotated. The current refresh-token grant remained unknown; replacement credentials were not installed.

## 8. Optional OAuth publishing and verification (not a blocker for the current Worker release)

### Current Google Console status (read-only check, 8 December 2026)

- Project remains `ai-nour`; OAuth user type is External and publishing status is Testing.
- Verification Center says verification is not required while the app remains in Testing.
- Data Access contains exactly `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, and `drive.file`; Gmail, Docs, and CalendarList scopes are absent.
- `Nupa Operations (Production)` exists and has exactly `https://api.nourchkair.com/oauth/google/callback` as its redirect URI. Callback dispatch is deployed but disabled; the owner-authorized token and Calendar operations were separately verified in production.
- No Console settings were changed during this check.

### Future publishing/verification sequence

1. Keep Operations and Admin clients separate; keep Admin local/private and identity-only.
2. Operations client credentials, admin/operator credentials, and the handoff encryption key are now installed. The local `.dev.vars.production` file is mode `0600` and gitignored; never paste or commit its values.
3. Search Console Domain-property ownership is owner-confirmed via Cloudflare DNS TXT. Confirm the public homepage, same-domain privacy policy, terms, support/developer contacts, and Branding fields remain accurate before any Google submission.
4. Keep OAuth External/Testing unless the owner explicitly chooses to make the OAuth consent available to any Google account. Publishing while unverified can show Google warnings and carries a 100-user cap; it is not needed for the current Worker release.
5. If the owner chooses publishing/verification, follow Google's current brand-verification and sensitive-scope process with accurate descriptions and a demo. Do not enable callback/handoff for that process without a separately approved one-time authorization plan.
6. Production FreeBusy and no-guest synthetic Calendar Meet create/reschedule/cancel checks passed. Public Contact and booking are active; visitor email/invitation capabilities remain separately gated. Migration `0017` is already applied; do not reapply it.

Official references: [Brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification), [OAuth app state overview](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview), and [Sensitive-scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification).

As of the latest 8 December checkpoint, no OAuth publishing or verification submission has been performed. Owner reauthorization completed; the production grant passed current refresh/scope checks and Calendar/Meet smoke tests. The Operations redirect and two clients are registered, branding is Nupa, and Google Cloud Data Access matches the four source scopes. The owner directed removal of both `documents.readonly` and `calendar.calendarlist.readonly` and reports that previously exposed client secrets have been rotated. No secret values are recorded. Migration `0017` is applied; callback dispatch is feature-gated and OAuth handoff is disabled. Source OAuth coverage is in `ai-nour/tests/google-oauth-flow.test.mjs`.
