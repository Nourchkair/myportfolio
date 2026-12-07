# Phase 2.9 — v1.8 legal and publication-readiness review

**Status:** Source-only owner-review candidate. This is not approval to publish, deploy, activate capabilities, change production data or configuration, run deletion, or change provider accounts. The legal pages remain marked **“Effective upon publication — date to be set when publication is approved.”** Consent version `2026-12-05-v1.8` identifies the copy and forces a fresh, current-version acceptance; it is not an effective date. This review is not legal advice or legal certification.

## Candidate outcome

- English and French Privacy Policy and Terms retain eight sections per language and preserve the material disclosures about data, providers, voice, AI limits, retention, rights, service email, appointments, and user choices.
- Combined legal copy is **2,635 words**, down from the **4,413-word v1.7 baseline (40.3%)**. The legal validator checks the reduction and required disclosures; passing it does not establish legal compliance.
- Consent uses `2026-12-05-v1.8`. Existing sessions without this current version are rejected and must accept the current Terms and Privacy Policy again before using Nupa.
- Stale CRM operations left in `applying` are recovered as uncertain and reconciled under worker fencing. Calendar success followed by a failed D1 commit remains pending/reconcilable rather than falsely confirmed; recovery uses deterministic/idempotent operations to avoid duplicate Calendar or CRM outcomes.
- Four legacy CRM scripts now exercise isolated tests with mocks/stubs instead of the retired booking API/provider path. They do not perform production or provider writes.
- No production Worker, database, provider account, production setting, capability flag, effective date, or visitor data was changed.

## Legal and provider review

This is a source review, not a determination that each law applies or that the deployed configuration meets it. Official materials reviewed include:

- **PIPEDA:** [Justice Canada, consolidated Act](https://laws-lois.justice.gc.ca/eng/acts/P-8.6/FullText.html) (current to November 12, 2026), including sections 5 and 8 and Schedule 1. Section 8 sets a 30-day response deadline for access requests and permits only specified extensions with notice. Section 5(2) expressly says that “should” in Schedule 1 indicates a recommendation, not an obligation; distinguish those recommendations from statutory duties. See also the [OPC accountability guidance](https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/the-personal-information-protection-and-electronic-documents-act-pipeda/p_principle/principles/p_accountability/) and [access-request guidance](https://www.priv.gc.ca/en/privacy-topics/accessing-personal-information/obligations-for-organizations/02_05_d_54_ati_02/).
- **Québec private-sector Act:** [Official consolidated Act P-39.1](https://www.legisquebec.gouv.qc.ca/en/document/cs/P-39.1), current to October 15, 2026. Sections 1.3.1–1.3.2 address responsibility and privacy governance; section 17 requires an assessment before an out-of-Québec communication, adequate protection, and a written agreement; section 23 requires destruction or anonymization when purposes are achieved, subject to statutory retention; sections 27–28 address access and rectification; section 32 requires a written response no later than 30 days. See [section 17](https://www.legisquebec.gouv.qc.ca/en/version/cs/P-39.1?code=se%3A17) and [section 32](https://www.legisquebec.gouv.qc.ca/en/version/cs/P-39.1?code=se%3A32). The 30-day statement in the draft reflects PIPEDA and Québec statutory deadlines, not an unrestricted right to deletion or a guarantee that every request must be granted.
- **French-language review:** [Québec Charter of the French Language](https://www.legisquebec.gouv.qc.ca/en/document/cs/C-11). Qualified French-language legal review remains outstanding; this review does not decide the Charter’s application to the service or certify the French version.
- **Google API data and agreements:** The Gemini terms point Paid Services to Google's [Data Processing Terms for Products Where Google Is a Data Processor](https://business.safety.google/processorterms/) for prompts and responses. The [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) (last updated February 15, 2024) is separately relevant to OAuth access to Google user data; it requires accurate, prominent disclosure and secure, limited use, and is not evidence of Gemini prompt handling. Google’s [Cloud Data Processing Addendum](https://cloud.google.com/terms/data-processing-addendum) and [Workspace subprocessor list](https://workspace.google.com/intl/en/terms/subprocessors.html) describe contractual processing and subprocessors for relevant services, but applicability depends on the actual service and accepted agreement.
- **Cloudflare:** [Cloudflare Data Processing Addendum](https://www.cloudflare.com/cloudflare-customer-dpa/), version 6.4, effective April 3, 2026. Its terms depend on the applicable customer agreement and acceptance; the public DPA alone does not show that it governs this deployment or satisfy Québec’s project-specific transfer assessment and written-agreement requirements.
- **Service email/CASL:** [CRTC CASL FAQ](https://crtc.gc.ca/eng/com500/faq500.htm). When an email is a commercial electronic message to an electronic address and no exemption applies, the FAQ identifies consent, sender identification, and unsubscribe requirements. Whether a particular requested service or appointment email is exempt or otherwise covered is fact-specific; do not assume every transactional label resolves CASL.

## Publication blockers and operational follow-up

1. **Gemini age/audience restriction (owner update, 2026-12-06):** At the time of this v1.8 review, the adult-audience assessment had not been supplied. The owner has since confirmed that Nupa is an adult/professional portfolio assistant, is not directed to minors, and is not likely to be used by people under 18. The v1.9 candidate records that intended audience while retaining the 18+ affirmation. This is the owner's audience assessment—not age verification, legal advice, or independent certification of Google's terms. Reassess if audience, promotion, or use changes; see `docs/phase-2.9-v1.9-owner-audience.md`.
2. **Gemini use category and billing:** Confirm the visitor-facing use qualifies as professional/business (not consumer) use under the current API terms, and verify the actual Cloud Project billing tier. Do not rely on paid-service data terms unless paid status is confirmed.
3. **Québec transfers and provider contracts:** Identify actual processing locations, subprocessors, product terms, and accepted DPAs; complete and retain the required Québec privacy impact assessment and written safeguards before any applicable out-of-Québec transfer. This source-only review does not verify completion.
4. **Retention:** The 365-day CRM and 730-day consent periods are targets, not active age-based deletion jobs. No automated backup schedule is active. Reconcile actual retention, backups, and purpose-based disposal with counsel and implement/verify any required operational schedule before describing it as active.
5. **Human review:** Obtain Canadian privacy counsel review of the legal basis, consent, retention, rights handling, provider transfers, and consumer terms; obtain qualified French review. Confirm service-email/CASL treatment and French-language requirements. No certification is claimed.
6. **Readiness QA:** Complete interactive English/French browser and accessibility QA, then separately verify production provider configuration and test integration behavior in a safe, isolated environment. Obtain explicit separate approval for publication/effective dating, merge/deployment, production changes, capability activation, deletion, or provider changes.

## Validation record

| Check | Result |
| --- | --- |
| Root `npm test` | Passed after the final legal-copy edit: build completed; 296/296 portfolio validation checks. |
| `cd ai-nour && npm test` | Passed after the final legal-copy edit: 223 tests, 0 failures. |
| `npm run validate:legal` | Passed sequentially after the build: 69/69 checks; 2,635 words; 40.3% reduction. |
| Isolated legacy CRM wrappers | Passed earlier in this review session with mocks/stubs; no provider or production calls. |
| JavaScript syntax checks and `git diff --check` | Passed after final legal-copy edit. |
| Security/API/public-control integration checks | Blocked: `ai-nour/.dev.vars` is absent. Port 8789 is occupied by an existing Worker; it was not contacted or stopped. |
| Desktop/mobile Playwright and axe audit | Not run: Playwright is unavailable and `AXE_SOURCE` is unset; no dependencies were installed. |
| Consent integration runner | Withheld because it recursively deletes `ai-nour/.wrangler/consent-test-state`, which already exists. Unit-level consent coverage passed in the Worker suite. |
| Provider-connected or production tests | Not run; no external provider actions or writes were made. |

## File scope and worktree

Candidate edits are limited to the bilingual legal pages and their validator; consent, visitor UI, CRM recovery/storage, related tests, and isolated test wrappers; and associated browser/validation scripts. Specifically, modified tracked paths are:

- `privacy/index.html`, `terms/index.html`, `scripts/validate-legal.mjs`, `scripts/validate.mjs`.
- `ai-nour/package.json`; `ai-nour/scripts/{compare-live-protocol,production-preflight,security-api,test-consent,test-crm-google,test-crm-sheet-sync-live,test-crm,test-lifecycle,test-public-controls,test-voice-gateway}.mjs`.
- `ai-nour/migrations/0016_booking_intent_details.sql`, `ai-nour/src/db/receptionist.js`, `ai-nour/src/privacy/consent.js`, `ai-nour/src/services/crm.js`, `ai-nour/tests/consent.test.mjs`, `ai-nour/tests/privacy-erasure.test.mjs`, `ai-nour/tests/receptionist.test.mjs`.
- `scripts/audit-mobile-accessibility.mjs`, `scripts/test-nupa-desktop.mjs`, `scripts/test-nupa-mobile-fixes.mjs`, `scripts/nupa-context-browser.js`, `scripts/nupa-node-selection-browser.js`, `scripts/opening-v3-browser.js`, `scripts/presentation-v3-chat.js`, and `src/ai-nour/{companion.css,companion.js,receptionist-ui.js,receptionist-ux.js}`.

Historical v1.6 and v1.7 review reports are preserved. The booking-recovery column is sequenced as migration `0016` after the already-tracked privacy-erasure migration `0015`; no managed or production migration was applied. Generated corpus timestamps are unchanged.
