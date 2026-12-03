# Phase 2.9.7 — Real-time voice receptionist

**Status: implemented and validated with local mocks; not deployed or enabled for production.** This phase integrates Live voice with the existing first-party receptionist. It does not authorize provider calls, managed migrations, account/credential changes, external writes, deployment, merge, or Phase 2.9.8 implementation.

## Architecture

- Text and Live share Nupa’s receptionist intent, bilingual prompts, owner/session/consent model, CRM service, scheduling policy, existing review UI, recovery flow, and Phase 2.9.6 email infrastructure.
- Live declarations expose only these receptionist capabilities: open/update an inquiry or booking draft; open appointment management or recovery; dismiss a visible draft; retrieve verified availability; select one rechecked time in the first-party form; and read a minimal projection of the current visitor owner’s appointments.
- `/api/tools/execute` validates Live tool names against the server-side Live declaration allowlist, validates arguments, and checks the owned session and current consent. It does not accept a tool call as authority to prepare or execute a protected action.
- `lookupMeetingAvailability` accepts either a bounded UTC interval or one `localDate` in the configured business timezone. Local dates are resolved server-side across timezone/DST boundaries. `selectMeetingSlot` checks the requested instant against current policy, Calendar FreeBusy, local holds, buffers, and the booking horizon again.
- The browser applies receptionist actions through the existing `receptionist-ui.js` controller. It displays editable contact fields, gives explicit transcription-review guidance, leaves all consent boxes unchecked, and presents returned times as choices—not reservations. The existing first-party consent, preview, confirmation, status, cancellation, recovery and reconciliation paths remain authoritative.
- Appointment tool responses contain only times, timezone and status. Draft contact values travel to the first-party UI but are not echoed in model responses. No recovery code/capability, confirmation token, Meet link, contact record, revision, or private Calendar event detail is sent to the model.
- No database migration was added. Existing session leases, cancellation fences, turn IDs, playback receipts, uncertain-operation handling, retention, cost accounting, and current limits remain unchanged: 600 voice seconds per browser credential/UTC day, at most two concurrent connections, and $2 daily/$15 monthly spend caps.

## Authorization and privacy boundary

- A transcript, spoken “yes”, tool call, repeated turn, resumed session, streamed output, or model statement is never authorization. Only the existing explicit first-party confirmation control can submit the exact visitor-reviewed protected action.
- Live tools cannot prepare confirmations, submit CRM actions, send email, issue recovery codes, or change Calendar events. Availability and slot selection are read/check-only; a selected time is neither reserved nor booked.
- Inquiry and booking arguments are strict, bounded, untrusted draft fields. The UI keeps them editable and requires the visitor to review spelling and every email character. Model-generated or spoken consent is never applied.
- Appointment lookup remains owner-scoped and privacy-minimized. Recovery stays inside the existing first-party flow and retains its generic responses, stored-email-only verification, rate limits, expiry and appointment-scoped capability.
- Dismissing a draft can revoke an unconsumed review; it cannot cancel an operation already in progress or completed. Stale/failed tool actions are fenced by the existing response/navigation epochs.

## Validation and evidence

All validation used synthetic data and mocked services. No Gemini, Calendar, Resend, production credentials, managed D1, external write, or deployment was used.

| Check | Result |
| --- | --- |
| `cd ai-nour && npm run build` | Passed. |
| `cd ai-nour && npm test` | **213/213 passed**, including prompt boundaries, narrow Live allowlisting, draft validation/privacy, bilingual prefill, local-date availability, rechecked slot selection, CRM confirmation/recovery, cancellation, accounting and gateway regressions. |
| Root `npm test` | **296/296 passed** portfolio validation checks. |
| `scripts/test-nupa-desktop.mjs` | Passed in Chromium with mocked browser/API/Live gateway. Covers English and French editable voice drafts, unchecked consent, safe tool responses, verified slot selection, and zero CRM confirmation/action writes, plus the existing Phase 2.10 voice cancellation, resume and UI regression cases. Playwright was reused from the local environment; no repository dependency or lockfile was changed. |
| Isolated local D1 migration checks | Fresh database applied 0001–0014. A separate database applied 0001–0010, then upgraded through 0011–0014. Temporary databases were removed; no managed database was accessed. |
| Diff hygiene | `git diff --check` passed. No schema or production configuration change was made. |

Synthetic browser captures are in [`docs/evidence/phase-2.9.7-desktop/`](evidence/phase-2.9.7-desktop/): [English inquiry draft](evidence/phase-2.9.7-desktop/03-voice-receptionist-inquiry-draft.jpg), [French inquiry draft](evidence/phase-2.9.7-desktop/03b-voice-receptionist-french-draft.jpg), and [verified slot selection](evidence/phase-2.9.7-desktop/04-voice-receptionist-verified-slots.jpg). These show mock UI states, not real provider results.

## Production gates and limitations

- No production flags or credentials were changed. Receptionist capability defaults remain false; managed flag values were not queried. Production `ENABLE_CRM_WRITES`, `CALENDAR_INVITES_ENABLED`, and `EMAIL_SEND_ENABLED` remain configured false, and production email sending is hard-disabled by `APP_ENV`. The pre-existing `VOICE_GATEWAY_ENABLED` setting was not changed by this work and is not approval to deploy or activate receptionist behavior.
- The browser fixture verifies UI wiring and zero mock writes, not Gemini’s real tool choice, transcription accuracy, date interpretation, Calendar availability, or acoustic delivery. The D1 checks validate migrations, not managed data.
- No real-provider, email, Calendar-write, mobile, or physical-device acceptance was performed. Actual English/French speech quality, microphone permissions, interruptions, recovery/resumption, billing reconciliation, and provider/network failure behavior still need separately authorized acceptance.
- Existing limits and feature flags were not increased or enabled. Do not infer production readiness from automated tests or screenshots.

## Owner decisions before activation

1. Confirm the business timezone and scheduling policy (meeting duration, working hours, notice, buffers and horizon) against the owner-approved Calendar configuration.
2. Review the voice-generated draft wording, field prefill, availability presentation, recovery UX, consent choices and retention expectations.
3. Decide separately whether/when to enable inquiry, availability, booking, appointment-change, recovery, and notification flags. Review each gate and rollback plan; this phase enabled none.
4. If real-provider or device testing is later approved, set a bounded test window, synthetic/controlled recipients, billing hard stop and operator/reconciliation plan first. Keep Calendar writes and email sending off until separately authorized.

## Phase 2.9.8 checklist — not started

- [ ] Reconfirm the accepted Phase 2.9.7 commit and the 0001–0014 migration sequence; coordinate any new migration number before adding one.
- [ ] Repeat fresh and upgraded **isolated local** D1 validation and the Worker, portfolio, gateway and desktop mock suites on the target integration SHA.
- [ ] Review tool allowlisting, owner/session/consent scope, draft privacy, first-party confirmation, recovery, cancellation, uncertain outcomes, receipts and cost accounting together; prove zero unapproved side effects.
- [ ] Obtain owner approval before any real-provider or physical-device acceptance. Test English/French, transcription corrections, timezones/DST, interruption, resume, cancellation, recovery and explicit confirmation with controlled data and agreed spend limits.
- [ ] Review production feature flags, Calendar/email/CRM gates, privacy/retention, monitoring, rollback and operational ownership. Do not enable flags, migrate managed D1, merge or deploy without separate authorization.

**Phase boundary:** this handoff completes Phase 2.9.7 only. Phase 2.9.8 remains a checklist; no implementation has started.
