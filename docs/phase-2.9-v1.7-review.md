# Phase 2.9 — v1.7 visitor workflow review candidate

**Status:** Uncommitted, source-only owner-review candidate. This is not approval to publish, merge, deploy, enable capabilities, change production data/configuration, run deletion, or change provider accounts. Legal pages remain marked **“Effective upon publication — date to be set when publication is approved.”** Consent version `2026-12-05-v1.7` identifies the revised copy; it is not an effective date. Canadian privacy counsel and qualified French-language review remain outstanding.

## Candidate outcome

- Booking availability is shown before the form asks for personal details. Selecting a time does not reserve it; availability is checked again on confirmation.
- A booking operation is reported confirmed only after Calendar state is verified. Linked contact, inquiry, consent, and booking records are created atomically after that verification. An uncertain Calendar operation may keep only the minimal booking details internally for recovery; it creates no CRM records until verified.
- Inquiry forms use the same **Send inquiry / Envoyer la demande** action for manual and AI-prefilled details. Conversation/model tools can open and prefill the first-party form but cannot submit it.
- Voice disclosure is visible and associated with the microphone control. After the visitor’s activation, the browser’s native microphone permission request follows; the **Start voice tour / Démarrer la visite vocale** action remains available.
- Visitor-facing status copy is simpler, avoids internal identifiers, and does not claim an email was sent or a booking was confirmed before verification.
- Protected confirmation tokens remain single-use and bound to owner, session, action, request key, and details. Confirmation expiry is five minutes; the two-minute operation hold and existing replay, ownership, revision, availability, and refresh protections remain.
- English and French privacy/terms copy describes the availability-first flow, verified booking, and temporary recovery operation. No unnecessary consent checkboxes were added.

## Data handling and safety notes

- The pending booking operation retains only name, email, optional organization, and locale in its booking-details column; the requested interval and Calendar timezone are already represented in operation columns. This supports recovery without duplicating interval data.
- Booking records and their linked contact/inquiry/consent evidence are committed only after Calendar verification. Retried operations remain idempotent.
- The visitor UI hides appointment IDs and revisions. Booking confirmation copy appears only after the verified completion result; pending and uncertain states direct the visitor to check again before retrying.
- No production Worker, managed database, provider account, email setting, or capability flag was changed. No external provider action was taken.

## Legacy integration scripts

The scripts `ai-nour/scripts/test-crm.mjs`, `test-lifecycle.mjs`, `test-crm-google.mjs`, and `test-crm-sheet-sync-live.mjs` still POST the retired `inquiryId` booking shape to `/api/crm/appointments`. The current API exposes booking through protected confirmation and action routes; `/api/crm/appointments` is read-only. These provider-facing integration scripts were not run or rewritten in this candidate: safely modernizing them requires a separately configured isolated test environment and explicit handling of Calendar writes. They should be updated before being treated as usable CRM integration tests.

## Review gates

1. Canadian privacy counsel should review consent, legal basis, international processing, retention, rights handling, and consumer terms.
2. A qualified French-language legal reviewer should review French terminology and equivalence; no legal certification is claimed.
3. Verify current provider configuration and terms separately before publication. This source review does not establish actual external retention or configuration.
4. Run interactive English/French browser QA for keyboard/focus, native microphone permission, availability-first booking, inquiry submission, and legal-language switching.
5. Obtain separate approval before publication/effective dating, merge/deployment, production data/configuration changes, capability activation, deletion, or provider changes.

## Validation record

| Check | Result |
| --- | --- |
| Root `npm test` | Passed: build completed; 296/296 portfolio validation checks. |
| `cd ai-nour && npm test` | Passed: 221 tests, 0 failures. |
| `npm run validate:legal` (after the root build) | Passed: 68/68 checks. An earlier parallel run raced the build; the sequential rerun passed. |
| `node --check` for updated desktop/mobile browser and validator scripts | Passed. |
| `git diff --check` | Passed. |
| Desktop/mobile Playwright browser QA | Not run: Playwright is unavailable; no dependencies were installed. |
| Accessibility axe audit | Not run: Playwright is unavailable and `AXE_SOURCE` is unset. |
| Security API integration | Not run: `ai-nour/.dev.vars` is absent and port 8789 is occupied by an existing Worker; that Worker was not contacted or stopped. Unit-level security coverage passed in the Worker suite. |
| Legacy CRM/provider integration scripts | Not run: they use the retired booking API shape and may perform provider-facing writes. |

All changes remain uncommitted. The historical `docs/phase-2.9-v1.6-privacy-review.md` was not overwritten.
