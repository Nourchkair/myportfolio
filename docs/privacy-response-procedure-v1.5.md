# Nupa privacy-request and incident-response procedure (v1.5 review)

**Owner:** Nour Chkair, Ottawa, Ontario, Canada
**Contact:** `nourchkair@gmail.com`
**Status:** Internal review procedure; Canadian counsel and French-language review required before publication or operational adoption.

This procedure is a response checklist, not legal advice or authorization to access managed production systems, change provider accounts, enable deletion, or deploy. Apply the statutes and regulator guidance in force when a request or incident occurs. Escalate uncertainty to qualified Canadian privacy counsel.

## A. Individual requests

### 1. Intake and triage

1. Receive access, correction/rectification, deletion, consent-withdrawal, restriction, or complaint requests at the privacy contact above. Accept a plain-language request; do not insist on a special form.
2. Record the received date, request type, reply channel, jurisdiction if known, and a random case reference. Keep the case tracker access-restricted. Do not place conversation contents, passwords, access keys, recovery codes, or unnecessary personal details in issue trackers or routine logs.
3. Acknowledge receipt promptly and explain that acknowledgement is not a decision or confirmation that deletion has finished. Identify any statutory response deadline immediately. Under PIPEDA and Québec private-sector law, access/rectification responses are generally due within 30 calendar days. Use only an extension permitted by the applicable law, notify the requester within the required time, state the reason and new deadline, and preserve proof of the notice.
4. For a request that may involve another province, the EU/UK, a child, litigation, a regulator, or a statutory exception, seek counsel promptly and continue tracking the earliest plausible deadline.

### 2. Verify identity and scope proportionately

1. Ask what data, account/session, inquiry, or appointment the person means. Request only information necessary to locate it.
2. Match an owned Nupa session/contact using the existing first-party owner/session references where available. Do not accept a model statement, a visitor-supplied record identifier alone, or a newly supplied email address as proof of ownership.
3. For appointment recovery, verification is sent only to the appointment's original stored email address. The code expires after 10 minutes, has at most five attempts, and successful recovery grants a capability for 15 minutes. Do not change the stored email as part of recovery. If original-email access is unavailable, stop automated recovery and use a separately verified manual process; never disclose another person's booking or confirm its existence to an unverified requester.
4. If identity cannot reasonably be confirmed, explain what additional, proportionate proof is needed. Do not collect identity documents by default. If refusing a request in whole or part, give the reason and applicable complaint/review route as required by law.

### 3. Access, correction, withdrawal, and complaints

- **Access:** search the relevant D1 session/messages and receptionist records, then the corresponding Google Sheets, Calendar, email-provider and administrator-inbox copies where they exist. Export only the requester’s information; check third-party information and legal exceptions before disclosure. Answer within the applicable deadline, including a “no records found” response when appropriate.
- **Correction/rectification:** verify the affected record and requested change. Correct inaccurate or incomplete records where required; propagate a verified correction to relevant mirrors/providers when feasible and legally required. Keep a minimal audit of the change and any copy that could not be corrected.
- **Consent withdrawal:** identify each scope separately (AI/voice consent, microphone, storage, response/contact, transactional email, and follow-up). Stop future processing that relies on the withdrawn scope, cancel unsent jobs where appropriate, and explain any processing or retention that continues on another lawful basis. Withdrawal does not erase processing already completed. The receptionist scopes `store`, `contact`, `transactional_email`, and `followup` are separate; do not infer one from another.
- **Deletion:** verify ownership, consider legal holds and statutory exceptions, and obtain the required explicit review before destructive processing. The 365/365/730/30-day targets below do not themselves run an age-based deletion job. A request-based deletion remains a separate reviewed process.
- **Complaint:** acknowledge promptly, preserve relevant material, investigate impartially, explain the outcome and any corrective action, and provide contact details for the Office of the Privacy Commissioner of Canada (OPC), the Commission d’accès à l’information du Québec (CAI), or another regulator with jurisdiction. Do not retaliate or condition unrelated portfolio access on withdrawing a complaint.

### 4. Deletion checklist across copies

Use the private admin workflow and approved, owner-scoped references. Never use a raw ad-hoc production query or provider console without separate authorization.

1. **D1:** inspect the case/task preview; cancel eligible queued mail; resolve active sessions, spend reservations, and uncertain/in-flight Calendar work before approval. Execute only if the relevant environment and capability gates are already separately approved. Verify each D1 target and preserve only the minimal permitted suppression/audit tombstone.
2. **Google Sheets:** locate rows by stable record IDs in every relevant tab, remove them, re-read the tabs, and record verified absence. A D1 deletion does not remove a Sheet mirror.
3. **Google Calendar:** resolve any uncertain create/update/cancel operation first. Delete or redact the matching event only when authorized, then query Calendar to verify absence/state. Do not treat an API acknowledgement or a Meet link as verification; Google may retain provider copies under its own terms.
4. **Resend and email copies:** Resend is the sole transactional email provider; its documentation states 30-day email-data retention, subject to plan/settings. Cancel unsent queued work, inspect provider retention/deletion options when available, and do not claim that an already delivered message can be recalled. Review any administrator inbox copy separately. Record provider retention or non-recallability accurately.
5. **Other copies and logs:** identify relevant audit, operational, billing/security and backup records. Retain only what is justified by law, security, accounting or a dispute; isolate it and document the reason and expected end/review date. No automated backup schedule is currently configured in source.
6. **Close only on evidence:** mark each target verified, retained under a stated exception, or unresolved. A case with any unresolved/unverified target remains partial/open. Send a final response listing completed actions, retained copies/limits and any provider uncertainty. Preserve minimal evidence of the decision without recreating deleted content.

## B. Privacy and security incidents

### 1. Immediate response

1. Anyone who discovers suspected loss, unauthorized access, disclosure, alteration, or unavailability involving personal information must contact the privacy owner immediately. Treat credible reports as time-sensitive, even before scope is known.
2. Contain access or further disclosure using the smallest safe action. Preserve relevant security and provider evidence, record discovery and containment times, and avoid deleting or overwriting evidence. Do not copy incident data into broad channels.
3. Notify affected service providers and obtain their incident facts through approved channels. Preserve provider notice, scope, affected locations/data, cause, containment, and continuing risk. Engage security and Canadian privacy counsel promptly.

### 2. Assess, document, and notify

1. Determine what happened, when it happened and was discovered, which systems/people/data are involved, the sensitivity and volume, the likely consequences, and whether containment is complete. Reassess as facts change.
2. Under PIPEDA, report to the OPC and notify affected individuals **as soon as feasible** when a breach of security safeguards involving personal information creates a **real risk of significant harm**. Consider whether another organization or government institution must also be notified. Keep a record of **every** breach for at least **24 months after the day the organization determines the breach occurred**, including non-reportable breaches and the basis for the risk assessment.
3. For Québec, enter every confidentiality incident in the incident register. When there is a risk of serious injury, notify the CAI and affected individuals as soon as the law requires; document notification dates and content. Keep the Québec incident-register information for at least **five years after the date the organization became aware of the incident**. Consult counsel on serious-injury assessment and any additional notice duties.
4. Assess other applicable federal/provincial/territorial laws and contractual duties; requirements can differ. Do not treat PIPEDA/Québec examples as an exhaustive Canadian jurisdiction analysis.
5. Where notice is required, use a clear channel and explain, in plain language, what happened, what information was involved, likely risk, protective steps taken, steps the person can take, and a contact for questions. Notify regulators through their current official forms/processes. Do not delay a legally required notice while waiting for a complete forensic investigation; consult counsel about a defensible initial notice and updates.
6. Maintain a restricted incident register with the facts necessary to demonstrate the assessment and response: event/awareness dates, affected data/system categories, approximate number of individuals, harm analysis, containment, decision and rationale, regulator/individual notice dates, service-provider coordination, remediation, and closure. Avoid storing unnecessary copies of the affected personal information in the register.

### 3. Post-incident

- Track corrective actions, owners, deadlines, and verification. Revoke exposed credentials through the approved owner-controlled process; this procedure itself does not authorize account changes.
- Review whether access, consent, retention, vendor controls, or the public disclosure needs correction. Update individuals/regulators when legally required.
- Close only after the risk and outstanding actions are reviewed. Preserve incident records for the required statutory period, then securely dispose of them under the applicable retention decision.

## C. Current implementation boundaries

- The application has a manual, owner-scoped privacy-request workflow with explicit administrator review and per-target outcomes. External Sheets, Calendar, Resend and administrator-inbox outcomes require separate verification.
- The source target schedule is 365 days for contacts/inquiries, 365 days after appointment completion/cancellation, 730 days for consent evidence, and 30 days for email metadata. These are approved targets, not a currently running CRM age-deletion job. They have not been written to managed production D1 by this review.
- Existing scheduled cleanup separately expires conversation sessions after seven inactive days and removes eligible email/webhook/operational records after 30 days. Queued/sending email jobs are excluded. Cleanup can lag if the scheduled Worker does not execute.
- This procedure does not activate feature flags, email, CRM writes, Calendar writes, deletion, managed D1 migrations, or provider accounts.

## D. Staged operational update — 8 December 2026

The owner selected the 365/365/730/30-day targets and authorized implementation for Nupa D1 only. Source now contains bounded automatic retention and the v2.1 bilingual disclosure, but neither has been deployed or published. Production D1 has no retention proposal or approval, migration `0018` is unapplied, and the live Worker remains on consent v2.0; therefore age-based CRM deletion is still inactive in production. Once released and separately approved in production, the schedule will cover inquiries/contact details after 365 days, appointments 365 days after end/cancellation, consent evidence after 730 days, and local service-email records/delivery events after 30 days. Contact details and owner linkage will be scrubbed when eligible; a minimal row may remain until associated consent evidence expires. Active requests/operations and queued/sending mail can defer cleanup. Google Calendar/Sheets, provider, delivered-email, and inbox copies remain outside the job. This engineering record is not counsel approval or a claim that external copies are deleted.

## Official guidance reviewed

- OPC, [Responding to access to information requests under PIPEDA](https://www.priv.gc.ca/en/privacy-topics/accessing-personal-information/obligations-for-organizations/02_05_d_54_ati_02/).
- OPC, [Mandatory reporting of breaches of security safeguards](https://www.priv.gc.ca/en/privacy-topics/privacy-for-businesses/privacy-breaches-at-your-business/gd_pb_201810/).
- Justice Canada, [PIPEDA Breach of Security Safeguards Regulations, section 6](https://laws-lois.justice.gc.ca/eng/regulations/SOR-2018-64/section-6.html?txthl=keeping).
- CAI Québec, [Incidents de confidentialité et mesures de sécurité — entreprises privées](https://www.cai.gouv.qc.ca/protection-renseignements-personnels/information-entreprises-privees/incidents-confidentialite-mesures-securite-entreprises).
- CAI Québec, [Access and rectification rights guide](https://www.cai.gouv.qc.ca/uploads/pdfs/CAI_DP_Droit_DEM_Angl.pdf?v=1707160189).

Review the current regulator guidance and legislation at the time of each incident or request; this source list is not a substitute for legal advice.
