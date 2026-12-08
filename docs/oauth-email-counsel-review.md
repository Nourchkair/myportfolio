# Counsel review brief: Google OAuth and transactional email

**Prepared:** 8 December 2026
**Purpose:** Factual review aid for counsel before enabling visitor-facing email or Calendar invitations following the public Contact/booking release. This is not legal advice or proposed policy language.

**Review status:** The owner reported that counsel reviewed and approved the then-current English/French disclosures against the production email flags and planned four-scope Google OAuth use, with no changes requested. That review predates public Contact/booking and Google-operation activation. It does not authorize visitor-facing email or Calendar invitations; counsel should confirm current disclosures before those gates are opened. This is owner-reported; no counsel correspondence was reviewed here.

## Current published disclosure

- The English and French Privacy Policy are version 1.9, effective 7 December 2026. The current consent version recorded for the Worker is `2026-12-06-v1.9`.
- Privacy Policy §3 says inquiry-related service email is used only “if enabled,” not for marketing; it describes appointment details, Calendar changes, CRM records, and recovery codes.
- Privacy Policy §4 says Google Workspace (Calendar, Sheets, or Drive) “may be used when enabled.” It says Resend is the transactional-email provider and automated sending is currently disabled in production.
- The French version contains corresponding statements. Both versions say no automated backup schedule is active.
- Branding links point to the public homepage, Privacy Policy, and Terms on `nourchkair.com`. The owner reports Search Console domain ownership was verified by DNS TXT through Cloudflare; the TXT value is not recorded.

## Production facts at brief preparation (8 December 2026, before limited public rollout)

- A read-only production admin check showed Resend delivery is enabled and the sender and internal recipient are configured.
- Production D1 feature flags are all **false** for Google writes, inquiries, availability, booking, appointment changes, visitor transactional email, reminders, recovery, owner notifications, and activity summaries.
- The production configuration also has public Nupa access and public contact disabled; CRM writes, Sheets sync, Calendar invitations, multi-calendar availability, OAuth handoff, and the OAuth queue-test endpoint are disabled. Nupa remains behind the beta-access gate.
- The 8 December release record documents one controlled queued-email test to the owner inbox as delivered. The test token was removed and the test endpoint is disabled. No visitor booking or contact workflow is enabled by that test.
- Therefore, distinguish the **enabled email delivery path** from **visitor-facing email features**, which remain gated. Counsel should assess whether “automated sending is currently disabled in production” is sufficiently precise for this state.

## Later limited chat/voice rollout (8 December 2026)

- After this brief was prepared, the owner authorized a limited Nupa chat/voice release: `PUBLIC_ACCESS=true`, `BETA_ACCESS_REQUIRED=false`; Worker `e311d802-6d18-40aa-9dac-ce04a0380905` is active at 100%.
- The production admin check confirms inquiry, availability, booking, appointment changes, visitor transactional-email, CRM/Sheets, Calendar/Google-write, and OAuth-handoff gates remain off. The rollout did not enable contact capture, booking, visitor emails, or Google data operations.
- Health and public metadata checks returned HTTP 200. Worker tests passed 240/240 and the build/dry-run passed; no real production chat or voice conversation was run as a post-deploy smoke test.

## Current production state after Contact/booking activation (8 December 2026)

- Public Contact/inquiries, availability, booking/changes, Google Calendar writes, Google writes, and Sheets sync are now enabled. The Operations OAuth grant passed a production refresh/scope check; OAuth remains External/Testing.
- Public contact and read-only availability smoke tests passed. A production synthetic Sheet was cleaned up, and a no-guest Calendar Meet event was created, verified, rescheduled, and cancelled. Temporary synthetic-write gates are off again.
- `EMAIL_SEND_ENABLED=true`. A daily aggregate activity summary to the configured owner inbox is enabled at 09:00 Toronto time; it contains activity/usage counts, not visitor details. Visitor transactional email, reminders, recovery, owner event notifications, and Calendar attendee invitations remain gated off. The earlier owner-reported counsel approval was against the prior configuration/disclosure facts and does not itself authorize these still-disabled visitor-facing features.
- Before enabling visitor email or attendee invitations, counsel should confirm that the current English/French disclosures adequately cover the now-active contact/booking and Google Workspace use and the proposed email behavior. No legal wording or consent version was changed by this release.
- Privacy retention/deletion enforcement remains disabled; the live admin privacy endpoint reports no configured deletion enforcement. No automatic deletion is represented as active.

## Google OAuth data and intended operational use

- The Operations OAuth app is External/Testing. Its Data Access configuration and source request contain four scopes: `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, and `drive.file`. Gmail, Docs, and CalendarList scopes are absent.
- The intended owner-authorized Operations use recorded in the release plan is: CRM data in the configured Google Sheet; availability checks and booking-event operations on configured Calendars; and app-created Drive files/backups. Visitors do not sign in to Google for these Operations features.
- At the time of this brief, the owner has not completed reauthorization with the replacement Operations credentials. A production integration check returned `GOOGLE_AUTH_REQUIRED`; OAuth handoff remains off. Google Workspace operations are therefore not currently available through that grant.
- Current gates matter: Google writes and Sheets sync are off, Calendar invitations and multi-calendar availability are off, and no public booking/contact workflow is enabled. The intended production use above should not be presented as currently active.

## Review topics

1. Does the current English/French Privacy Policy accurately distinguish the enabled Resend delivery path and owner-only test from disabled visitor-facing inquiry/booking emails? If not, what exact disclosure should replace or qualify the current wording?
2. Does the policy adequately explain the owner-authorized Google Workspace access—what data is accessed, the purposes for Sheets, Calendar, and Drive, where it is stored or shared, and how retention/deletion works? In particular, should it distinguish the operator’s Google account data from visitor details that may be placed in the operator’s Sheet or Calendar?
3. Is the existing “may be used when enabled” wording sufficiently specific for the planned four-scope OAuth verification and applicable Google API User Data / Limited Use disclosures, or is more detail required?
4. Do any approved policy changes require a new policy/consent version, renewed visitor consent, or additional launch steps? Please confirm English/French consistency.

## Approval boundary

The owner reports approval of the current disclosures for the facts above; no replacement wording or consent-version change was requested. This record does not independently verify counsel’s advice and is not legal advice. It does not authorize publishing, OAuth verification submission, enabling email workflows, or opening production gates.
