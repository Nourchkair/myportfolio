# Counsel review brief: Google OAuth and transactional email

**Prepared:** 8 December 2026
**Purpose:** Factual review aid for counsel after the public Contact/booking release, addressing staged v2.1 disclosures before enabling visitor-facing email or Calendar invitations. This is not legal advice or proposed policy language.

**Review status:** The owner reported that counsel approved v1.9 and the then-current configuration. That review predates public Contact/booking, Google-operation activation, and later disclosures. The owner has asked to confirm that visitor reminders are covered by the current disclosures. Counsel review of v2.1 is pending; no counsel correspondence was reviewed here. Keep visitor-facing email and Calendar invitations gated until review is confirmed.

## Published v2.0 disclosure and staged v2.1 draft

- The English and French Privacy Policy and Terms currently published are version 2.0, effective 8 December 2026. Production Worker `8c0e77cc-4e73-40a9-8ebf-41feffae7c30` enforces consent `2026-12-08-v2.0`. Version 2.1 policy and browser/Worker consent changes are staged but not published/deployed.
- Privacy Policy §3 describes booking data and says that, if enabled, appointment email may include confirmations, changes, 24-hour and 1-hour reminders, or recovery codes sent to the booking email. It says reminders are currently disabled.
- Privacy Policy §4 says Google Workspace (Calendar, Sheets, or Drive) may be used when enabled; Resend handles service email. It discloses the active daily 09:00 Toronto-time owner report, including aggregate activity counts and AI usage/cost estimates but no visitor names, contact details, messages, or appointment details. Visitor email remains disabled.
- Terms §3 describes conditional 24-hour and 1-hour reminders and says they are currently off. Terms §5 points to the owner’s aggregate activity and AI-usage summary.
- The proposed v2.1 English/French copy adds automatic D1-only age-based cleanup: 365/365/730/30-day periods, a minimal consent-evidence row, and the exclusion of Google/provider/inbox copies. The published v2.0 policy remains the live disclosure. Both source versions say no automated backup schedule is active and reminders are off.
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
- `EMAIL_SEND_ENABLED=true`. The activity-summary D1 flag, production capability, and preference are on; the owner receives a daily aggregate report at 09:00 Toronto time. Visitor transactional email and reminder flags are false, and production does not allow the `reminders` capability. Recovery, per-booking owner notifications, and Calendar attendee invitations remain gated.
- The staged v2.1 English/French disclosures identify conditional 24-hour and 1-hour appointment reminders and the active owner summary. The earlier owner-reported v1.9 counsel approval does not itself confirm these revised disclosures or authorize opening visitor-email or attendee-invitation gates. Obtain explicit review before enabling them.
- The selected D1 retention schedule is staged in source/configuration but not active in production. The 365/365/730/30-day schedule is not yet proposed or approved in production D1; migration `0018` and v2.1 Worker/Pages deployments remain pending. Google Calendar/Sheets, delivered messages, provider and inbox copies are excluded from the proposed job.
- Visitor transactional-email and reminder flags remain false, the production `reminders` capability remains absent, and Calendar attendee invitations remain off. Retention does not enable visitor messaging.

## Google OAuth data and intended operational use

- The Operations OAuth app remains External/Testing. Its Data Access configuration and source request contain four scopes: `spreadsheets`, `calendar.events`, `calendar.events.freebusy`, and `drive.file`. Gmail, Docs, and CalendarList scopes are absent.
- The intended owner-authorized Operations use recorded in the release plan is: CRM data in the configured Google Sheet; availability checks and booking-event operations on configured Calendars; and app-created Drive files/backups. Visitors do not sign in to Google for these Operations features.
- The authorized Operations grant passed production refresh/scope checks. Google writes, Sheets sync, multi-calendar FreeBusy, and public booking/contact are active; OAuth handoff remains off. Visitors do not sign in to Google.
- Calendar attendee invitations remain off. The current Google Workspace use and visitor data placed in the owner’s Sheet or Calendar should be reviewed against the proposed v2.1 disclosure before publication.

## Review topics

1. Does v2.1 accurately disclose the active owner-only aggregate report and the fact that visitor transactional email—including 24-hour and 1-hour appointment reminders—remains disabled? Is any additional visitor notice or consent needed before activation?
2. Does the policy adequately explain the active owner-authorized Google Workspace use—what data is accessed, the purposes for Sheets and Calendar, where visitor details are stored or shared, and how retention/deletion works?
3. Is the existing “may be used when enabled” wording sufficiently specific for the planned four-scope OAuth verification and applicable Google API User Data / Limited Use disclosures, or is more detail required?
4. Is the v2.1 English/French wording consistent and sufficient, and are any further changes, renewed visitor consent, or launch steps needed before visitor emails or Calendar invitations are enabled?

## Approval boundary

The owner directed preparation of v2.1 and the staged source uses the new consent version, but v2.1 has not been published/deployed and counsel review is not confirmed. This record does not independently verify counsel’s advice and is not legal advice. It does not authorize OAuth verification submission, enabling visitor email workflows, or opening Calendar attendee-invitation gates.
