# Phase 2.9 — v1.6 privacy and consent review candidate

**Status:** source-only review candidate. Publication, deployment, merge, capability activation, production database changes, deletion runs, and external provider/account changes are not authorized by this review. The legal pages remain marked **“Effective upon publication — date to be set when publication is approved.”** Consent version `2026-12-04-v1.6` identifies the revised acceptance copy; it is not a publication or effective date.

## Candidate outcome

- Portfolio browsing remains available without Nupa. Nupa’s onboarding now has one affirmative action with direct Terms and Privacy links and an explicit age statement.
- v1.5 consent does not satisfy v1.6. A visitor must accept the revised copy; prior acceptance is not reinterpreted.
- Voice has a short, contextual in-product action followed by the browser’s native microphone permission prompt. Microphone permission is not remembered in application storage.
- A manual inquiry is sent in one affirmative submit action. AI-prefilled inquiry details keep a separate first-party review and confirmation. Unsubmitted form fields are not saved in browser storage.
- Inquiry submission records `store`, `contact`, and `transactional_email`; it does not grant `followup`. Transactional email remains conditional on service configuration and approval controls.
- Appointment booking, rescheduling, and cancellation still require a separate first-party review and explicit confirmation. Speech or model output alone cannot authorize them.

## Visitor journeys and exact copy

### Portfolio and Nupa onboarding

Visitors may browse the portfolio independently. Choosing Nupa opens the consent dialog before guarded AI use. The visitor can review the linked Terms and Privacy Policy before selecting the affirmative action. The browser stores the current version, action identifier, age/Terms/Privacy booleans, and acceptance timestamp; the Worker rejects missing, stale, or incomplete current-version consent.

**English disclosure**

> Nupa sends your messages and relevant portfolio context, including interests inferred from what you share, to Google Gemini; when you start voice, it also sends live microphone audio. Sessions are set to expire after 7 days without activity; cleanup may be delayed. The administrator may review conversations for support and security. Avoid sensitive or confidential details.

**English affirmative statement**

> By continuing, you confirm that you are 18 or older, accept the Terms of Use and consent to the processing described above and in the Privacy Policy.

Button: **Let's explore**. The Terms of Use and Privacy Policy are linked in that statement.

**Avis en français**

> Nupa transmet vos messages et le contexte pertinent du portfolio, y compris les intérêts déduits de ce que vous partagez, à Google Gemini; lorsque vous démarrez la voix, l’audio en direct du microphone est aussi transmis. Les sessions sont configurées pour expirer après 7 jours sans activité; le nettoyage peut être retardé. L’administrateur peut consulter les conversations pour le soutien et la sécurité. Évitez les renseignements sensibles ou confidentiels.

**Énoncé affirmatif en français**

> En continuant, vous confirmez avoir 18 ans ou plus, acceptez les Conditions d’utilisation et consentez au traitement décrit ci-dessus et dans la Politique de confidentialité.

Bouton : **Explorons**. Les Conditions d’utilisation et la Politique de confidentialité sont liées dans cet énoncé.

### Voice

Voice is optional. From the visible Nupa dock, the visitor chooses the voice control, reads the contextual disclosure, and selects **Start voice / Démarrer la voix**. Only then does the browser request microphone permission; audio capture and streaming follow the visitor action and native permission. The visitor can cancel, decline browser permission, use text, or stop voice.

**Contextual microphone disclosure — English**

> Starting voice sends your microphone audio to Google Gemini for real-time processing. Your browser will ask for microphone permission. You can stop at any time.

**Avis contextuel du microphone — français**

> En démarrant la voix, l’audio de votre microphone sera traité en temps réel par Google Gemini. Votre navigateur vous demandera l’autorisation d’utiliser le microphone. Vous pouvez arrêter en tout temps.

The voice-tour screen uses the same processing and browser-permission facts, with a **Start voice tour / Démarrer la visite vocale** action. No persistent microphone-consent flag is stored. Browser permission remains under browser control.

**Voice-tour disclosure — English**

> Your microphone audio is sent to Google Gemini for real-time processing. Your browser will ask for microphone permission. You can stop at any time.

**Avis de la visite vocale — français**

> L’audio de votre microphone est transmis à Google Gemini pour traitement en temps réel. Votre navigateur vous demandera l’autorisation d’utiliser le microphone. Vous pouvez arrêter en tout temps.

### Inquiry

The first-party form requests name, email, optional organization, category, message/reason, and language. It does not request phone number, role, budget, timeline, or requested service.

**Submission disclosure — English**

> By submitting, you authorize Nour to store these details to handle this inquiry, use them to respond, and send only directly related service email if enabled. This does not authorize unrelated follow-up or marketing.

**Avis de soumission — français**

> En soumettant la demande, vous autorisez Nour à conserver ces renseignements pour la traiter, à les utiliser pour vous répondre et à envoyer uniquement des courriels de service directement liés, si cette fonction est activée. Cela n’autorise ni suivi sans lien ni marketing.

**Unsubmitted-form notice — English**

> Your unfinished form is not saved to browser storage. Reviewing does not submit it or send an email.

**Avis sur le formulaire inachevé — français**

> Le formulaire incomplet n’est pas enregistré dans le stockage du navigateur. La vérification ne soumet pas la demande et n’envoie aucun courriel.

**Submission-review disclosure — English**

> Submitting authorizes storage for this inquiry, use of these details to respond, and only directly related service email if enabled. It does not authorize unrelated follow-up or marketing; no email is claimed to have been sent.

**Avis de vérification avant soumission — français**

> La soumission autorise la conservation pour cette demande, l’utilisation de ces renseignements pour y répondre et uniquement les courriels de service directement liés, si cette fonction est activée. Elle n’autorise ni suivi sans lien ni marketing; aucun courriel n’est présenté comme envoyé.

For a manual inquiry, the button says **Submit inquiry / Soumettre la demande** and performs the preview plus execution after that affirmative visitor action. When information was extracted from the conversation, the button says **Review inquiry / Vérifier la demande**; the visitor can edit, then use a separate first-party confirmation. The review explains that only the inquiry is submitted and does not claim that an email has been sent.

### Appointments and legal pages

The existing first-party review and confirmation boundaries for booking, rescheduling, and cancellation remain. The service verifies ownership, current record revision, expiry, availability, and final operation outcome. A spoken “yes,” AI output, selected slot, request receipt, or provider write attempt alone is not confirmation.

`privacy/index.html` and `terms/index.html` now carry bilingual v1.6 candidate text. The Privacy Policy describes the data categories, provider roles, international processing, qualified retention, rights/request route, and operational limits. The Terms preserve eligibility, AI limitations, first-party action requirements, and service boundaries. Full legal-page text is in those files; publication dates are intentionally unset.

## Consent, backend, and security changes

- Browser and Worker use `2026-12-04-v1.6`. Worker consent validation requires `age18`, Terms and Privacy acceptance, the exact `lets_explore` action, and matching current Terms/Privacy versions. v1.5 or incomplete consent is rejected for guarded sessions.
- The browser explicitly records the single action identifier when the visitor chooses the onboarding button. The server validates this request field; it is not an independent cryptographic attestation that a human clicked the UI.
- Inquiry preview may normalize details without submission authorization so the prefilled flow can show a review. Actual inquiry execution requires `submissionAccepted: true`; the UI adds it only on the final submit/confirm request. The Worker rejects execution without it.
- On successful inquiry execution, the Worker creates consent rows only for `store`, `contact`, and `transactional_email`. Each row carries source `receptionist-v1.6` and evidence containing consent version, action `submit_inquiry`, server-captured time, and locale. `followup` is not granted. The transactional email queue remains subject to feature flags, operator-approved recipients, and current consent checks.
- The inquiry confirmation bearer token remains short-lived, single-use, and bound to owner, session, action, request key, and normalized details; it stays in controller memory, not the DOM or browser storage. Existing credential handling remains distinct: the server-issued owner token is in `localStorage`, a private-beta access key (when used) is in `sessionStorage`, and provider secrets remain server-side.
- Unsubmitted form text is held only in the page’s current JavaScript state. Task persistence is not enabled until an inquiry submission has started; the browser-storage cleanup path removes stale draft state.
- Existing ownership, input validation, idempotency, rate/spend limits, administrator restrictions, deletion review controls, and default-deny receptionist/calendar/email capabilities were not loosened by this candidate.
- No historical v1.5 review file or database evidence was rewritten, and no production data was accessed or changed. This change updates source and local build artifacts only; it does not modify a production Worker, managed D1, provider account, or capability flag.

## Retention and operational caveats

- Conversation sessions are configured to expire after seven inactive days, but scheduled cleanup may lag. This is not an exact deletion guarantee; Google and other providers may retain limited records under their own terms.
- CRM targets remain targets, not active age-based deletion jobs: contacts/inquiries/appointments are targeted at 365 days and consent evidence at 730 days. The source does not automatically delete aged CRM records. No production database policy or deletion job was changed.
- Google Gemini paid-service wording is qualified and does not promise zero retention or retroactively apply paid-tier terms to historical processing. International processing is disclosed, but this candidate does not assert that a Québec transfer assessment or required written safeguards have been completed.
- Production source configuration sets `EMAIL_SEND_ENABLED = "false"`. Resend is configured as the provider, but this candidate did not enable sending or change any provider settings. If separately enabled later, only directly related service messages authorized by the submission disclosure are in scope; unrelated follow-up and marketing are not.
- The onboarding `acceptedAt` value originates in the browser and is normalized by the Worker (including bounding future values); the existing-session consent endpoint also adds a server `recordedAt`. Inquiry-purpose evidence is captured server-side at execution. This distinction should be considered in any later evidence/audit design.

## Review gates and unresolved concerns

1. Canadian privacy counsel must review the legal basis and consent design, Canadian/Québec privacy requirements, international-processing safeguards, response timelines, retention wording, deletion limitations, and contract/consumer terms.
2. A qualified French-language legal reviewer must confirm that the French copy is equivalent and appropriate for Québec terminology. No legal certification is claimed.
3. Confirm the live provider configuration and current Gemini/Cloudflare/Google Workspace/Resend terms before any publication; this source review is not proof of external configuration or provider retention behavior.
4. Run interactive browser/accessibility QA for English and French onboarding, keyboard/focus behavior, native microphone permission, manual inquiry one-action submission, AI-prefilled inquiry review, and legal-language switching. Browser QA was not run for this candidate because browser tooling was unavailable.
5. Obtain separate approval before setting an effective/publication date, merging, publishing, deploying, changing production data, activating capabilities, running deletion, or changing external providers.

## Validation record

| Check | Result |
| --- | --- |
| `cd ai-nour && npm test` | Passed: 219 tests, 0 failures. |
| Root `npm test` | Passed: build completed; 296/296 portfolio validation checks passed. |
| `npm run validate:legal` (after the root build completed) | Passed: 67/67 checks. An earlier parallel invocation raced the local build and reported missing `dist` files; rerunning after build passed. |
| `git diff --check` | Passed. |
| Browser QA | Not run; browser tooling unavailable. |
| Production/API/provider integration | Not run as part of this review. No external provider or production configuration was changed. |

## Changed files

- `ai-nour/scripts/compare-live-protocol.mjs`
- `ai-nour/scripts/production-preflight.mjs`
- `ai-nour/scripts/security-api.mjs`
- `ai-nour/scripts/test-consent.mjs`
- `ai-nour/scripts/test-public-controls.mjs`
- `ai-nour/scripts/test-voice-gateway.mjs`
- `ai-nour/src/db/receptionist.js`
- `ai-nour/src/privacy/consent.js`
- `ai-nour/src/services/crm.js`
- `ai-nour/tests/consent.test.mjs`
- `ai-nour/tests/receptionist.test.mjs`
- `docs/phase-2.9-v1.6-privacy-review.md` (this report)
- `privacy/index.html`
- `scripts/audit-mobile-accessibility.mjs`
- `scripts/nupa-context-browser.js`
- `scripts/nupa-node-selection-browser.js`
- `scripts/opening-v3-browser.js`
- `scripts/presentation-v3-chat.js`
- `scripts/test-nupa-desktop.mjs`
- `scripts/validate-legal.mjs`
- `scripts/validate.mjs`
- `src/ai-nour/companion.css`
- `src/ai-nour/companion.js`
- `src/ai-nour/receptionist-ui.js`
- `src/ai-nour/receptionist-ux.js`
- `terms/index.html`

The historical `docs/phase-2.9-v1.5-privacy-review.md`, `docs/privacy-response-procedure-v1.5.md`, and `docs/phase-2.9.8-owner-configuration.md` remain unchanged; their v1.5 references are historical snapshots.
