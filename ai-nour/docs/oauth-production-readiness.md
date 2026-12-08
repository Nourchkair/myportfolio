# Production OAuth — Phase 4 approval and configuration package

Status (7 December 2026): **Use the existing Google Cloud project `ai-nour` for production. The protected Operations OAuth callback and local one-time handoff are implemented in source and covered by tests, but are not deployed; migration `0017` is not applied to production. The app remains External/Testing. Console branding is now Nupa, the exact Operations redirect is registered, and separate Operations/Admin clients were created. By owner direction, the source OAuth request omits `documents.readonly` and `calendar.calendarlist.readonly`; Google Cloud Data Access was updated and reloaded to verify that it matches the four source scopes. Gmail scopes remain removed; Gmail API is enabled but unused. Current refresh-token validity and granted scopes are unknown. No verification was submitted, the app was not published, and no Worker secret or refresh token was installed. The two newly created client secrets appeared in the Console tool transcript unexpectedly; the owner reports that both have been rotated. Replacement credentials have not been installed; exposed values must not be used.**

**Earlier 8 December checkpoint — superseded below:** Worker `df16543c-695a-4fdd-8a98-2fbd5b7dea8a` was active with OAuth handoff and multi-calendar availability disabled; migration `0017` was pending at that checkpoint.

**Release update (8 December 2026, later checkpoint):** At the owner's direction, D1 migration `0017_google_oauth_handoff.sql` was applied to `ai-nour-production`; Wrangler now reports no pending migrations and the handoff table exists. No OAuth variables, secrets, refresh tokens, access gates, CRM flags, or Google-write flags were changed. A read-only Google Cloud Console check reconfirmed External/Testing, showed verification is not required while Testing, and confirmed the four approved Data Access scopes (`spreadsheets`, `calendar.events`, `calendar.events.freebusy`, `drive.file`) and the exact Operations callback. The handoff remains disabled. Replacement Operations credentials are still not installed, and the existing refresh token's validity and granted scopes remain unknown. Public booking is still blocked pending secure credential installation, owner reauthorization, exact-scope validation, Calendar smoke tests, and a deliberate OAuth publishing/verification decision.

**Readiness record:** See [`../../docs/phase-2.9-v1.9-release-readiness.md`](../../docs/phase-2.9-v1.9-release-readiness.md) for the legal/provider review and the later 8 December production checkpoint. The owner confirms desktop/mobile acceptance, legal/French review, billing/headroom, and secure preparation of replacement credentials; these are owner-confirmed, not independently reverified here. Replacement credentials remain uninstalled.

## Production status

- Production Worker: `https://api.nourchkair.com`
- The last recorded production configuration used the existing client ID/secret and refresh token, installed as Workers Secrets; no current token check was possible in this worktree. Those credentials predate the planned separate production Operations/Admin clients.
- Sheets and Calendar were validated in production with synthetic rows/events and cleaned up.
- The last recorded refresh-token check (27 November 2026) showed `refresh_token_expires_in` of about **565,769 seconds (~6.55 days)** because the app was External/Testing. Current validity is unverified.
- The source now includes a production-only callback at `/oauth/google/callback`, protected by hashed one-time state, PKCE, exact-host/redirect validation, exact granted-scope matching, encrypted D1 handoff, and atomic one-time retrieval through a local CLI. The callback page never displays a credential. The local scripts are `npm run google:oauth:start` and `npm run google:oauth:handoff`.
- The exact callback URI `https://api.nourchkair.com/oauth/google/callback` is registered on the new Operations client and declared in `wrangler.production.toml`. Migration `0017` is applied, and the active Worker includes the callback dispatch; it remains deliberately unregistered because `GOOGLE_OAUTH_HANDOFF_ENABLED=false` (a read-only request to the path returns 405). Enabling it requires separate `GOOGLE_OAUTH_HANDOFF_SECRET` and `GOOGLE_OAUTH_OPERATOR_TOKEN` Worker secrets in addition to valid Operations client credentials and `ADMIN_TOKEN`; the handoff secrets and replacement Operations credentials are not installed.
- The Google Console now has `Nupa Operations (Production)` (Web application, exact Operations redirect, AI-agent checkbox enabled) and `Nupa Admin (Production)` (Web application, no redirects, AI-agent checkbox off). Branding is Nupa and user support email is `nourchkair@gmail.com`; homepage, policies, domain and developer contact were left unchanged. The development client was not changed.
- **Credential incident:** the Console tool transcript unexpectedly included the two new client secret values. The owner reports that both have been rotated. Replacement credentials have not been installed; do not use the exposed values. No values or client identifiers are recorded here.

**Historical next-action note (7 December 2026; superseded by the later 8 December updates):** deployed-consent alignment was then unverified and migration `0017` was pending. Consent alignment is now verified and migration `0017` is applied. Remaining work is credential installation, owner reauthorization, Calendar testing, and the OAuth verification/publishing decision. Do not use the exposed secret values.

## 1. Current state

- Google Cloud project: `ai-nour` (selected for production; the separate `ai-nour-prod` project was not available in the project picker).
- OAuth app: External, **Testing**.
- The previously recorded Data Access set was `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, `drive.file`, `documents.readonly`, and `calendar.calendarlist.readonly`. On 7 December 2026 the owner directed removal of the Docs and CalendarList scopes. The source and Google Cloud Data Access now match at four scopes: `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, and `drive.file`; the Console list was reloaded and verified. The production token's actual granted scopes remain unknown.
- Console previously categorized `calendar.events`, `documents.readonly`, and `spreadsheets` as sensitive; `calendar.calendarlist.readonly`, `calendar.events.freebusy`, and `drive.file` as non-sensitive. The Worker has no Docs or CalendarList API consumer. Do not request those scopes or claim those features; synchronize and verify Google Cloud Data Access before any future consent or verification submission.
- The latest Data Access update removed only `gmail.send` and `gmail.compose`, then confirmed their absence after reloading. Other scopes and API enablement were left unchanged; Gmail API remains enabled but unused. An existing refresh token or previously issued grant may still carry old Gmail authorization until the token is replaced or the grant is revoked.
- Development redirects:
  - `http://127.0.0.1:8791/auth/google/callback` (admin login)
  - `http://localhost:8787/oauth/google/callback` (legacy local operational helper; not used by the new production callback)
- The prior local operational flow used a server-side `.dev.vars` file; no such credential file is present in this worktree, and credentials must never reach the browser.
- Admin login uses a separate OAuth flow with basic `openid`, `email`, `profile` scopes and a signed HttpOnly session cookie.
- Bilingual policies are published at `https://nourchkair.com/privacy/` and `https://nourchkair.com/terms/`; the published pages show v1.9. The last recorded production Worker deployment is v1.4, and its current consent-version enforcement was not verified in the latest review. Do not assume the published pages, browser source, and Worker runtime are aligned; see the dated readiness checkpoint. The portfolio and Nupa are both covered. Nupa eligibility is 18+.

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

1. Complete brand verification first. It is usually automated; compliant results are valid for 7 days.
2. Publish the brand before requesting data-access verification.
3. If/when release gates allow submission, confirm Google Cloud Data Access still matches the owner-approved four-scope source set. Provide truthful evidence for each remaining sensitive permission; do not request or imply Docs or CalendarList features. Evidence must also accurately describe the single configured CRM Sheet, multi-calendar availability/event operations, and app-created Drive files/backups.
4. Provide a short demo if requested. It should show the consent screen, exact requested scopes, implemented CRM/Calendar/Drive use, and that all transactional email uses Resend with no Gmail access. Do not claim use of Documents access.
5. Sensitive-scope review can take up to about 10 days; allow more time for questions.
6. No Gmail restricted-scope security assessment is expected because Gmail is out of scope.
7. Only after approval, publish the app out of Testing and reauthorize the operational account once with `access_type=offline` and `prompt=consent` to obtain a durable refresh token.
8. Store the refresh token and client secret as Worker secrets. Never put them in the browser, repository, or CRM sheet.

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

**Graceful degradation:** if the Testing-mode refresh token expires, Nupa chat, voice, portfolio, consent, ownership, rate limits and spending controls continue to work. Google Workspace endpoints and visitor-facing CRM/Calendar/email actions remain gated; one protected owner-only Resend queue test has passed. The admin status exposes the OAuth mode and this limitation.

## 7. Published privacy and terms

Published policy pages (reviewed 7 December 2026):

- `https://nourchkair.com/privacy/`
- `https://nourchkair.com/terms/`

The English and French Privacy Policy and Terms pages show **version 1.9** with the owner-selected effective date **7 December 2026**. The owner confirms Canadian privacy counsel and qualified French-language review are complete and approved; this is owner-confirmed. Browser and Worker source use consent `2026-12-06-v1.9`. The active Worker `df16543c-695a-4fdd-8a98-2fbd5b7dea8a` was verified in the Cloudflare code view to enforce that consent version against both policy versions.

Operational facts reflected in the policies:

- Conversations: rolling 7 days; operational/error logs and non-queued email records 30 days; CRM until business need/deletion; cost/audit/idempotency records retained longer; no active automated backup schedule.
- Resend is disabled.
- Google API Services User Data Policy / Limited Use statement included.
- AI Studio showed **Pro / Tier 1 Prepay** under **Portfolio Nour**, while Google Cloud Billing previously listed project **AI Nour** as billing-disabled. The owner now confirms billing/headroom are good and directs marking them resolved; this is owner-attested and was not independently rechecked. Do not submit personal, sensitive, confidential or third-party information.
- Visitor-facing CRM/Calendar/email writes remain disabled; one separately approved owner-only Resend queue test was sent and delivered.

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
- The exact Operations redirect is registered in Google Console, but the Worker callback is not deployed.

The latest verified Data Access update removed `gmail.send` and `gmail.compose`; the Gmail API remains enabled but unused. The previous six-scope list included the unused Docs and CalendarList scopes. The owner removed both from source, and Google Cloud Data Access now matches the four-scope source list; the Console page was reloaded and verified. The existing token's granted scopes remain unknown. Nupa checks FreeBusy for `GOOGLE_CALENDAR_AVAILABILITY_IDS` (set to the two owner-approved IDs in `wrangler.production.toml`) and creates/manages appointments on `GOOGLE_CALENDAR_ID`; it does not list events or discover calendars dynamically. Explicitly configured calendar IDs do not require the CalendarList API. The configured variable takes effect only after an approved Worker deployment. On 7 December 2026, the owner shared the primary Horizon2 Operations calendar (`nourchkair@horizon2operations.com`) with `nourchkair@gmail.com` at exactly **See only free/busy (hide details)** (`freeBusyReader`). The permission is visible in the owner's sharing settings, and the calendar is listed in the personal account with the same permission shown in its Calendar settings. This verifies Google Calendar sharing, not the currently unknown scopes or validity of the Worker's existing OAuth token.

The OAuth refresh token's current validity and granted scopes are unknown. Changing the source request or Google Cloud Data Access does not by itself prove an already-issued token/grant has lost scopes; after approval, replace or revoke the old grant and verify the new token. The owner directed treating the pre-rollout FreeBusy check as done; this is an owner-directed checklist status only. No Nupa/API-level FreeBusy smoke test was run.

**7 December manual-action snapshot — superseded by the 8 December status below:** the source requests four scopes, and the owner reports the exposed client secrets have been rotated. The current refresh-token grant remained unknown; replacement credentials were not installed.

## 8. Remaining Google and release actions

### Current Google Console status (read-only check, 8 December 2026)

- Project remains `ai-nour`; OAuth user type is External and publishing status is Testing.
- Verification Center says verification is not required while the app remains in Testing.
- Data Access contains exactly `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, and `drive.file`; Gmail, Docs, and CalendarList scopes are absent.
- `Nupa Operations (Production)` exists and has exactly `https://api.nourchkair.com/oauth/google/callback` as its redirect URI. The route code is deployed but remains disabled; this confirms neither a working token nor operational Calendar access.
- No Console settings were changed during this check.

### Remaining sequence

1. Keep Operations and Admin clients separate; keep Admin local/private and identity-only.
2. Install the owner's rotated Operations client credentials through the secure secret workflow. Do not place them in chat, source control, logs, or an ordinary file.
3. The private `ai-nour/.dev.vars.production` operator file is absent from the current workspace. The OAuth CLI requires `ADMIN_TOKEN` and `GOOGLE_OAUTH_OPERATOR_TOKEN` in that file with mode `0600`; do not paste either value into chat or commit the file. If the current admin token cannot be recovered, coordinate a deliberate rotation rather than guessing or reusing an unknown value.
4. Decide whether to submit the sensitive-scope verification and publish the app. Publishing/verification must truthfully describe the implemented Sheets, Calendar and Drive use; do not claim Docs, CalendarList, or Gmail access.
5. Once credentials are ready, the owner must complete the one-time Google consent. Enable the handoff only for that approved operation, verify exact granted scopes, retrieve/install the refresh token securely, and disable handoff immediately afterward.
6. Test FreeBusy on the configured calendars and synthetic create/reschedule/cancel behavior, including fail-closed availability and idempotency. Only then activate Calendar writes and booking.
7. Public access, contact capture, CRM writes, and booking remain gated until these checks and public acceptance tests pass. Migration `0017` is already applied; do not reapply it.

As of the latest 8 December checkpoint, no publish, verification submission, replacement credential installation, or reauthorization has been performed. The Operations redirect and two clients were created, branding was updated, and Google Cloud Data Access was reloaded and verified to match the four source scopes. The owner directed removal of both `documents.readonly` and `calendar.calendarlist.readonly` and reports both exposed client secrets have been rotated. No secret values are recorded. Migration `0017` is applied; callback dispatch is deployed but remains feature-gated. Source OAuth coverage is in `ai-nour/tests/google-oauth-flow.test.mjs`.
