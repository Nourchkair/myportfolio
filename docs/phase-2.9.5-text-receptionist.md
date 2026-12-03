# Phase 2.9.5 — Nupa text receptionist

**Status (3 December 2026):** implemented and locally validated with synthetic records and mocked integrations; not activated or deployed. The Phase 2.10 experience-reliability branch is already merged at `531d0c7`. This handoff does not start Phase 2.9.6 or the Phase 2.9.7 voice receptionist.

## Scope delivered

Nupa now offers a first-party bilingual text workflow when a visitor expresses clear professional interest, requests a meeting, or asks to manage an appointment. Ordinary portfolio questions remain in the conversation. The shared intent and prefill helpers are used by the Worker and browser UI; explicit first-party actions remain outside model authority.

- Inquiry form: pre-fills only details found in the visitor’s conversation, lets them correct everything, and collects full name, email, an optional organization, inquiry category, a short reason, and language. Name/email/organization are removed from the prefilled reason where recognized.
- Required consent choices for storage and contact are separate from optional transactional-email and future-follow-up scopes. Optional scopes start unchecked. The exact submitted fields and consent decisions are shown before the action.
- Meeting workflow: collects the inquiry first, then requests only server-returned availability. Visitors choose a verified slot before seeing a second, exact booking review.
- Appointment manager: lists appointments scoped to the existing owner credential and supports separately confirmed rescheduling or cancellation. Ownership, current revision and policy are checked again server-side.
- Status and recovery: operations use stable per-tab request keys and the existing server status endpoint. A refresh never replays an operation or restores a confirmation token; it offers a fresh review or a status check instead.
- English/French copy, keyboard focus handling, Escape dismissal, screen-reader labels/status, responsive layout and correction paths are included.

## API and authority boundary

The chat and Live-model tool sets do not include a mutation tool. Text tools can only open a workflow or retrieve limited, verified data; Live declarations exclude those tools, and the tool route rejects receptionist tool calls marked as Live. A deterministic bilingual intent fallback can open the first-party card without depending on model tool selection.

| Route | Purpose |
| --- | --- |
| `POST /api/crm/availability` | Server-verified availability projection; no Calendar event details |
| `GET /api/crm/appointments` | Current owner’s minimized appointment projection |
| `POST /api/crm/confirmations` | Validate details and issue a short-lived, action/session/request-bound confirmation |
| `POST /api/crm/confirmations/revoke` | Revoke an unused confirmation on dismissal, edit, or replacement |
| `POST /api/crm/actions` | Execute only the action whose confirmation token was explicitly submitted |
| `POST /api/crm/actions/status` | Return the authoritative result for a request key; does not replay it |

Tokens exist only in the receptionist controller’s memory closure and are sent in authenticated POST bodies. They are absent from transcripts, model context, DOM, URLs, browser storage, and the synthetic QA call recorder. Tab-scoped `sessionStorage` contains token-free drafts and operation keys only, and only after the required inquiry-storage/contact consent or for appointment management. Server-side confirmation hashes, atomic reservations, owner/session/action/revision checks, idempotency and uncertain-operation handling remain authoritative.

Appointment information returned to the model omits names, emails, appointment IDs, Meet links and Calendar content. The owner-authorized first-party manager may show the visitor’s own verified Meet link. Availability is derived from the existing private FreeBusy projection and configured policy; private event titles, attendees and descriptions are never returned.

## Scheduling and activation gates

The server policy defaults remain 20-minute weekday meetings, 9:00–17:00 America/Toronto, 24-hour notice, a 15-minute buffer, a 14-day horizon, and Google Meet. The existing validated policy applies booking suspension, unavailable dates, vacations and date-specific schedule exceptions. Every selected time is revalidated at preparation and execution; an unknown or incomplete Calendar availability response fails closed.

The implementation remains inactive by default:

- `ENABLE_CRM_WRITES=false` remains in the development Worker configuration, and the service categorically blocks CRM writes in `production`.
- Independent receptionist capability flags remain default-off; availability additionally requires verified Calendar authorization, and booking/changes require their own flags and Google-write gate.
- Email delivery, visitor allowlists/consent, and operator notifications retain their separate existing controls. No notification is claimed as sent by the visitor receipt.
- Do not enable any public capability until the owner approves real operating hours/exceptions, privacy and consent copy, appointment-account recovery expectations, notification audiences and recipients, and fresh Google scope/authorization checks.

No managed migration, credential/OAuth change, real Calendar write, real email, external CRM write, spend-cap change, or deployment was performed. All service tests use in-memory SQLite and mocked Calendar/email integrations; browser QA uses a local synthetic API adapter.

## Phase 2.10 coordination and limitations

The work is additive to the merged Phase 2.10 contracts. It uses the existing chat turn/replay path and the existing `actions` response channel for first-party visual actions; it does not change streaming previews, cancellation, committed replies, Live transport, presentation state, or tool-result authority. Normal conversation remains available around a receptionist task.

The visitor must retain the existing owner credential to review or change appointments; a new self-service credential-recovery flow is not included. Natural-language detection is intentionally conservative and covers common English/French phrasings; other wording can still be offered by the text model, but ordinary portfolio questions should not be promoted automatically. Calendar outcomes that are uncertain remain pending for authoritative status/operator reconciliation, not optimistic success.

Business rules for a voice receptionist remain Phase 2.9.7. The current Live model has no receptionist workflow tools; this phase does not add voice-specific workflow or authorization logic.

## Synthetic visual QA

These screenshots show a local mock with synthetic `example.invalid` data, not a live service. Desktop used a 1440px viewport; French mobile used 390px width with no horizontal page overflow. The visual QA exercised the review card, verified that no action call occurred before the dedicated confirmation button, and inspected token-free tab recovery.

- [Inquiry review — desktop](screenshots/phase-2.9.5-receptionist-desktop.png)
- [Inquiry review — French mobile](screenshots/phase-2.9.5-receptionist-mobile-fr.png)

## Validation

The Worker suite covers bilingual intent/prefill, limited tool responses and Live exclusions, token-free draft projection, required/optional consent, inquiry locale/organization persistence, confirmation replacement/revocation, owner/revision checks, availability privacy, Calendar conflict handling, status/idempotency, flags and existing Phase 2.10 regressions. Aside browser QA additionally exercised inquiry preparation, explicit submission, refresh/re-preparation without token recovery, appointment review, availability selection and rescheduling with a synthetic API adapter.

Final local results (3 December 2026):

- `cd ai-nour && npm test` — 200/200 tests passed.
- `npm run validate` — 296/296 checks passed; build completed.
- `node --check` on the modified browser and Worker JavaScript modules — passed.
- `git diff --check` — passed.

No external integrations, managed migrations or deployment are part of validation.
