# Phase 2.9.8 — combined acceptance and production-readiness preparation

**Status: locally validated candidate; production and external acceptance remain blocked.** This report records synthetic/mock validation and owner gates. It is not authorization to enable production receptionist capabilities, execute real deletion, contact providers, apply managed migrations, merge, deploy, or begin Phase 3.

## Checkpoint and scope

- Phase 2.9.7 remains accepted at its documented local-mock level; see [`phase-2.9.7-voice-receptionist.md`](phase-2.9.7-voice-receptionist.md). No real-provider or physical-device acceptance is inferred.
- The Phase 2.10 implementation already on this branch was checked against checkpoint `6c2072c`: `git range-diff 63fcb25..6c2072c eee40c0..83b9be8` reports `6c2072c = 83b9be8`. Phase 2.10 changes were not duplicated. The 31 bilingual presentation segments and their existing workflow, cancellation, and financial boundaries remain covered by the Worker/root validations.
- Candidate base before this work: `052fa21` on `phase2/phase-2.9-secure-data-foundations`. The new work is a preparation candidate, not a production release.

## Work covered

- Added additive migration `ai-nour/migrations/0015_privacy_erasure_tasks.sql` for owner-scoped deletion requests and per-target outcomes. Applying the schema creates no request, schedules no age-based deletion, and deletes no data.
- Added a staged privacy-erasure service: owner/session checks, suppression while a request is open, explicit admin review, active-session/Calendar-operation checks, idempotent and retryable tasks, stale-task recovery, and scoped D1 cleanup. Text, Live, and gateway session-write paths fail closed for a session under review. The D1 cleanup removes the referenced session/messages and related CRM, consent, notification, webhook, recovery, action-ledger, reservation, lease, and diagnostic records. Unlinked cost/accounting and admin audit records are not treated as conversation content. Completed tombstones retain only a pseudonymous subject hash and task state; unresolved external tasks retain only the minimal opaque references needed for retry/verification, cleared on terminal outcome.
- Calendar deletion uses the Google Calendar delete endpoint and is verified by a subsequent lookup. A still-present event remains failed/unverified. Sheets rows are deleted by stable first-column record ID and re-read to verify absence. Resend and administrator-inbox copies require explicit operator review; delivered messages are not assumed recallable. A case is completed only when every target is verified; unresolved or retained copies remain partial.
- Added a production capability allowlist. Database flags alone cannot activate a production capability. CRM writes, email delivery, and privacy deletion retain separate environment and capability checks. Deletion additionally requires explicit server-side approval settings and an approved D1 retention policy; no periods are assumed by default.
- Added a fail-closed LAN/device API resolver and an isolated, in-memory HTTPS mock harness. Device-test mode is same-origin, HTTPS-only, private-network scoped, rejects API overrides, and cannot fall back to production. The mock exposes no Gemini, Google, Resend, CRM, Calendar, tool, or Live path.
- Updated the bilingual privacy-policy text as a **proposal only**; see the review gate below. The existing legal/consent version was not advanced.

## Validation evidence

All new lifecycle data was synthetic. Provider-facing services were mocked; no real Gemini/provider request, external write, managed migration, credential/account/DNS change, or deployment was performed.

| Check | Result |
| --- | --- |
| `cd ai-nour && npm test` | **219/219 tests passed** (216 top-level, including nested subtests). Includes migration upgrade paths, owner/contact isolation, active-session suppression, default-deny gates, stale-task recovery, Calendar verification failure/retry, and Sheets deletion verification. |
| `npm run validate` | **296/296 checks passed**; 5 projects, 6 journey chapters, and 21 active assets. |
| `npm run validate:legal` | **81/81 checks passed**. This checks repository text/build consistency; it is not legal approval of the proposed wording. |
| `cd ai-nour && npm run build` | Passed; knowledge build reported 108 chunks and content hash `eddbfb26e24f8bce`; UI bundle built. Timestamp-only generated corpus/entity changes were excluded from the candidate. |
| Changed JavaScript `node --check` | Passed for the API resolver, companion, privacy service, DB, admin routes/UI, mock harness, and privacy tests. |
| Local-only HTTPS harness smoke | Passed on `127.0.0.1`: static page, mock owner/session, French NDJSON reply, `live_enabled=false`, and Live/CRM requests rejected with 503. The server was stopped and its temporary certificate/key removed. No physical device was used and no certificate was installed/trusted. |
| `git diff --check` | Passed on the final candidate before staging. |

The harness smoke exercised the mock API directly, not a full browser/mobile acceptance run. No human device, microphone, Bluetooth, real-provider latency, Calendar/Sheets account, or external email behavior is certified here.

## Open owner/legal gates

1. **Privacy policy and consent version:** the English/French changes clarify that no automated CRM-age schedule is active, requests require review, and delivered/provider copies may remain. Owner/legal review must decide whether these are material changes, reconcile the effective/updated dates, and determine whether the combined Terms/Privacy consent version must advance (the client currently uses `2026-11-27-v1.4`). Do not publish these edits or deploy them as an approved policy before that review.
2. **Retention policy:** CRM retention periods remain `unset`. The owner/legal reviewer must choose the four periods (`contactsAndInquiriesDays`, `appointmentsAfterEndDays`, `consentEvidenceDays`, `emailMetadataDays`) and approve the proposal explicitly in D1. No recommendation is silently adopted or enforced.
3. **Production capabilities:** review and approve each capability separately, with least privilege and a rollback plan. Runtime environment activation, `ENABLE_CRM_WRITES`, `EMAIL_SEND_ENABLED`, database feature flags, and provider/OAuth readiness are independent checks. Privacy deletion additionally requires `PRIVACY_RETENTION_POLICY_APPROVED`, `PRIVACY_DELETION_ENABLED`, the `privacy_deletion` production capability, and the approved D1 policy. All remain off unless separately approved.
4. **External acceptance:** real Gemini/provider calls; real Calendar/Sheets delete verification; Resend/admin-inbox retention; physical-device/browser acceptance; and any controlled recipient test require a separately approved test window, owner, safe synthetic records, spend limit, and stop/rollback plan.
5. **Operations and migration:** migration `0015` has only been exercised through isolated SQLite fresh/upgrade tests. No Wrangler-managed or production D1 migration was run. Review the exact target SHA and migration ordering before any separately approved local Wrangler or managed operation.

## Operator procedure if separately authorized

1. Verify the requester’s ownership using the approved first-party session/contact references. The API requires an owner-scoped session and contact; do not use an unverified email address or model assertion as authorization.
2. Review the case in the private admin UI. It suppresses the referenced session/contact while review is open. Resolve active voice/text reservations and in-flight Calendar operations before approval; approval fails closed while they remain active.
3. Approve only after the D1 policy and independent environment gates are ready. Use the explicit admin confirmation; inspect the target list before processing.
4. Process the idempotent tasks and verify Calendar/Sheets outcomes. Resolve Resend and administrator-inbox copies manually against the provider. Record `deletion_verified` only after checking the provider; use `not_recallable` only when a copy is retained and cannot be removed. Never describe a partial case as completed.
5. Keep the case pseudonymous and record only the minimum outcome/reason code. Opaque record/event references remain only while retryable tasks are unresolved and are cleared on terminal outcomes; retain the minimal audit/tombstone needed to prevent reintroducing the deleted subject. If a provider outcome is uncertain, stop and investigate rather than retrying or claiming success.
6. Keep age-based retention preview-only until the owner-approved periods and an independently authorized enforcement change exist. Disabling the environment/capability gates stops further processing; it does not undo already completed external effects.

## Release boundary

This candidate remains unmerged and undeployed. No production receptionist activation, production privacy deletion, real external write, managed migration, DNS/account/credential change, provider call, or Phase 3 work was performed. Physical-device and real-provider acceptance remain pending explicit approval.
