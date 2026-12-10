# Phase 6 — Contact and operational workflows

- **Date:** 2026-12-09
- **Branch:** `feature/nupa-interactive-agent`
- **Baseline:** `1cb752f8a0c49047de2308ae1f19f813225e4e5f`
- **Status:** COMPLETE — owner-accepted source/isolated scope; production activation remains separately gated
- **Implementation commit:** `b437e28` (local; not pushed)
- **Scope:** P6.01–P6.06 only. No Phase 7 work, merge, or deployment.

## Outcome

The contact and booking experience now reports only capabilities the server says are effectively eligible. Appointment recovery is hidden from the assistant’s tool list and first-party UI unless its current flags, policy, production activation, recovery secret, and Resend configuration allow it. Availability failures are distinct from a verified empty calendar or a suspended schedule. Booking results show available time, duration, status, and reference; a visitor may explicitly download a local `.ics` file for a confirmed appointment. The file contains no attendee contact details and does not create an invitation or call Google.

The private operator overview now includes aggregate email, Calendar operation, recovery, and spend-reservation signals with fixed follow-up actions. It contains no visitor identifiers, email addresses, message text, or appointment details. Receptionist integration health reads only a cached Google status snapshot; it does not force a token refresh or query Calendar, Sheets, or Drive.

These source and isolated-test results do not activate or prove production capabilities.

## Capability and authorization matrix

| Capability | Dated production evidence | Checked-in production configuration | Effective boundary / Phase 6 treatment |
|---|---|---|---|
| Inquiry, availability, booking, changes | Phase 1 authenticated snapshot (2026-12-09): D1 flags enabled | CRM writes and `inquiries`, `availability`, `booking`, `changes`, and `calendar_writes` are configured | D1 flags, server policy, owner/session authorization, explicit first-party confirmation, and Google authorization remain independent gates. OAuth health is point-in-time, not a guarantee of future availability. |
| Visitor transactional email | D1 flag disabled | Global Resend sending and `transactional_email` activation are configured | No email was sent. User copy remains conditional and does not claim delivery. Current v2.1 counsel review is unresolved. |
| Appointment reminders | D1 flag disabled | `reminders` is not in the production activation list | Not offered or activated. |
| Appointment recovery | D1 flag disabled | `appointment_recovery` is not in the production activation list | UI and assistant tool are gated by a non-probing D1/config eligibility check. It also requires the recovery and transactional-email production gates, current policy/flags, a recovery secret, and Resend sender credentials. No recovery email was sent. |
| Per-event owner notifications | D1 flag disabled | `owner_notifications` is not in the production activation list | Remains disabled. |
| Aggregate owner summaries | D1 flag enabled | `activity_summaries` is in the production activation list | Existing aggregate-only path is preserved; it does not include visitor message/contact content. No summary was sent. |
| Calendar attendee invitations | Not enabled in the runtime snapshot | `CALENDAR_INVITES_ENABLED=false`; no invitation activation | Remains disabled. Local ICS download is visitor-triggered and is not an invitation. |
| Google Meet | Meet creation passed in the 2026-12-08 synthetic production smoke recorded in OAuth readiness docs; not re-probed in Phase 6 | Calendar write path configured | Slot copy now names Meet only when the availability response says it is included. No Calendar event was created in Phase 6. |
| OAuth / Calendar / Sheets | Phase 1’s 2026-12-09 status was operational; earlier production scope/FreeBusy checks are dated 2026-12-08 | OAuth handoff disabled; OAuth mode External/Testing | Phase 6 performed no OAuth or provider health probe. Such a probe may refresh OAuth. External/Testing tokens may expire after seven days; use the owner-approved reauthorization procedure if needed. Publishing is an owner decision and was not performed. |
| Retention | Phase 1 snapshot reports approved, environment-enabled D1-only retention: contacts/inquiries 365 days, appointments 365 days after completion/cancellation, consent evidence 730 days, local email metadata 30 days | Production privacy-deletion capability is configured | Existing retention behavior is unchanged. No production cleanup or retention mutation was performed. |
| Local development | Not applicable | `ai-nour/wrangler.toml` keeps CRM writes and email delivery disabled | Tests use isolated SQLite/D1-compatible fixtures, mocks, and local build checks only. |

**Evidence sources:** [`phase-01-current-state.md`](phase-01-current-state.md), [`ai-nour/docs/oauth-production-readiness.md`](../../ai-nour/docs/oauth-production-readiness.md), `ai-nour/wrangler.production.toml`, and `ai-nour/wrangler.toml`. Runtime evidence is dated; checked-in configuration is not proof of current live state.

## Implementation record

- `ai-nour/src/routes/session.js`, `ai-nour/src/services/conversation.js`, and `ai-nour/src/tools/registry.js`: effective recovery eligibility appears in metadata, unavailable recovery tools are omitted/rejected, and eligibility failures fail closed.
- `ai-nour/src/services/appointment-recovery.js`: eligibility also requires usable Resend configuration; existing consent, ownership, one-use challenge, expiry, rate-limit, and appointment-scoped capability checks remain.
- `src/ai-nour/receptionist-ui.js`, `src/ai-nour/receptionist-calendar.js`, `src/ai-nour/companion.js`, and `src/ai-nour/contact-receptionist.js`: recovery copy/actions are capability-gated; slot copy reflects the verified Meet field; availability and appointment-list failures no longer look like empty successful results; completed booking details and explicit local calendar download are shown.
- `ai-nour/src/db/index.js`, `ai-nour/src/routes/admin.js`, and `ai-nour/admin/admin.js`: add aggregate operational queue/reservation/recovery counts, privacy-safe fixed next steps, and a visible private-dashboard follow-up panel. `ai-nour/src/integrations/google/index.js` exposes a cached-only snapshot, and the receptionist health route no longer forces provider calls.
- `ai-nour/tests/receptionist-calendar.test.mjs`, `ai-nour/tests/receptionist-ui.test.mjs`, `ai-nour/tests/google-adapters.test.mjs`, `ai-nour/tests/tools.test.mjs`, `ai-nour/tests/receptionist.test.mjs`, and `ai-nour/tests/production-voice-guard.test.mjs`: local ICS safety, disabled recovery, no-probe OAuth health, effective capability, aggregate privacy, and existing lifecycle/failure/idempotency coverage.

## Validation

| Check | Evidence | Boundary |
|---|---|---|
| Worker build | `npm run build` — passed; knowledge and public UI bundles built | Local build only; no deployment. |
| Worker unit/integration suite | `npm --prefix ai-nour test` — 278 passed, 0 failed | SQLite/D1-compatible fixtures and mocked integrations; no production call. |
| Root build and validation | `npm run validate` — 325/325 checks passed | Builds local static assets and runs source validators only. |
| JavaScript syntax | `node --check` on changed Worker, admin, and visitor UI modules — passed | Does not establish browser or production behavior. |
| Browser/device workflow | Not run | No booking, local-download click, production contact outage, physical device, or real provider acceptance is claimed. |

No production email, Google status probe, OAuth action, Calendar/CRM/Sheets mutation, production database mutation, paid provider call, spend-cap change, merge, or deployment occurred.

## Gate outcomes

| Gate | Outcome | Evidence / remaining boundary |
|---|---|---|
| G6.1 — No promise of unavailable email, invitation, or recovery; pending is not confirmed | **PASS — source/isolated scope** | Recovery gating, conditional Meet copy, delivery-neutral email wording, explicit pending/unavailable messaging, and no-invitation ICS behavior are covered by source and unit checks. Production runtime flags were not re-read. |
| G6.2 — Verified authority and explicit first-party confirmation for mutations | **PASS — isolated scope** | Existing CRM, recovery, and Contact authorization/idempotency tests pass. This phase does not bypass the first-party confirmation boundary. |
| G6.3 — Isolated failures/duplicates covered; live authorization/legal dependencies recorded | **PASS — isolated scope** | Existing tests cover ambiguous Calendar/email outcomes, duplicate booking/retry behavior, OAuth error/scope handling, recovery expiry/one-use, and no-probe health. Owner/legal gates remain open below. |
| G6.4 — Independent Contact fallback; alerts/rollups contain no visitor PII | **PASS — local service/source scope** | Standalone Contact route tests pass; overview serialization is checked for absence of synthetic PII/message content. No deployed outage or physical-device journey was run. |

## Open owner actions and acceptance boundaries

- Preserve visitor transactional email, reminders, recovery, and per-event owner notification flags as disabled until the owner’s v2.1 counsel review and separate activation decision.
- If Google-backed workflows become unavailable, the owner may follow the controlled reauthorization steps in [`ai-nour/docs/oauth-production-readiness.md`](../../ai-nour/docs/oauth-production-readiness.md). Do not publish the OAuth app or enable handoff without separate approval. The External/Testing seven-day lifecycle remains a durability risk.
- The admin cached health snapshot is deliberately non-probing. It can report `unverified` until a separately approved health check has populated a fresh cache; never treat a stale snapshot as current operational proof.
- P5 G5.3–G5.4, P2/P3 acceptance, and later comprehensive provider/device gates remain open. Phase 6 does not close or waive them.

**Decision:** **P6 is COMPLETE** at the owner-accepted source/isolated scope. Restricted production capabilities remain disabled; OAuth/counsel/activation decisions are separate operational boundaries. Do not merge, activate restricted capabilities, or deploy under this record.
