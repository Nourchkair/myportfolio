# Phase 2.9.4 — Nupa receptionist administration

**Status (3 December 2026):** implementation and local synthetic validation for review; not activated. No Google Console or credential changes, managed migrations, real Calendar writes, email delivery, external CRM sync, or deployment were performed. Do not begin Phase 2.9.5 until this handoff is reviewed.

## Scope delivered

The existing private admin surface now has separate receptionist sections for overview, inquiries, appointments, scheduling, notifications, integration health, pending Calendar reconciliation, and privacy/data management. Existing platform controls remain under Platform navigation.

- Overview counts come from D1 and carry a source/generated timestamp. Visitor activity is an aggregate of sessions/owner hashes, not an external analytics estimate.
- Inquiry administration shows contact and submitted inquiry details only behind admin authentication. Operators can set follow-up status and private notes; audit entries record the opaque inquiry ID, status, and note length—not contact details, submitted text, or note contents.
- Appointment views are D1 projections. They omit owner hashes, Calendar event IDs/titles/attendees/descriptions, and Meet links. Sync state distinguishes pending/problem/not-linked/linked-but-not-reverified; a D1 link is not presented as proof of current Calendar state.
- Schedule settings include regular hours, timezone, weekdays, booking suspension, unavailable dates, vacation periods, and date-specific hour/closure exceptions. The server validates them and the existing slot validator applies them.
- Notification settings expose fixed templates and timing/preferences. Template content is not editable here. Visitor delivery still requires the existing approval/allowlist/consent checks; recipients are never caller-selected. Aggregate summaries contain totals only.
- Integration health reports configured, disabled, operational, authorization-expired, missing-permission, unavailable, and unverified states without exposing credentials or Calendar content. Google health may refresh OAuth and perform read-only authorization/metadata/FreeBusy checks; it does not create, edit, or delete provider data. Resend delivery is not probed by sending a message.
- Privacy inventory and retention queries are aggregate across receptionist-related D1 records, including conversation messages and email delivery events. Retention preview counts records before a proposed cutoff and is audited; it neither changes policy nor deletes data. No retention period has been selected or enforced.

## API and data contract

All new routes are under `/api/admin` and use the existing `requireAdmin` guard:

| Route | Purpose |
| --- | --- |
| `GET /receptionist/overview` | D1 activity aggregates and generation time |
| `GET /receptionist/health` | Integration health and permission state |
| `GET, PATCH /receptionist` | Read/update validated scheduling policy |
| `GET, PATCH /receptionist/notifications` | Read/update notification preferences; fixed template catalog |
| `GET /receptionist/privacy` | Aggregate inventory and unenforced retention state |
| `POST /receptionist/privacy/retention-preview` | Audited, preview-only counts for 1–3650 proposed days |
| `GET /receptionist/operations` | Minimal metadata for uncertain Calendar operations |
| `POST /receptionist/operations/:id/reconcile` | Existing bounded idempotent verification/retry, subject to write gates |
| `GET /inquiries?status=…` | Filtered private inquiry records and current consent scopes |
| `PATCH /inquiries/:id` | Update follow-up status/internal notes; audit only status and note length |
| `GET /appointments?period=…&status=…` | Filtered privacy-minimized appointment records |

`GET /bookings` remains as a compatibility route but now uses the same minimized upcoming-appointment projection. Appointment filters are `period=upcoming|historical|all` and `status=all|confirmed|cancelled|rescheduled|pending|sync_problem`; inquiry filters are `all|new|reviewed|follow_up|resolved`.

Migration `ai-nour/migrations/0013_receptionist_administration.sql` adds `follow_up_status`, `internal_notes`, `reviewed_at`, and `resolved_at` to `inquiries`, plus a follow-up-status index. It is additive; it does not alter or delete existing records.

## Security and activation gates

All new capability flags default to `false` independently:

`receptionist_inquiries_enabled`, `receptionist_availability_enabled`, `receptionist_booking_enabled`, `receptionist_changes_enabled`, `receptionist_transactional_emails_enabled`, `receptionist_reminders_enabled`, `receptionist_owner_notifications_enabled`, and `receptionist_activity_summaries_enabled`.

These flags are not activation by themselves. Existing server-side gates remain in force:

- Receptionist CRM operations require `CRM_WRITES_ENABLED` and are categorically blocked in `production` by the service layer.
- Availability requires its capability flag, Calendar configuration/authorization, and a successful private FreeBusy check. Booking additionally requires its own flag and `google_writes_enabled`; changes have a separate flag and preserve owner/session/revision/consent checks.
- Calendar operations retain explicit confirmation, deterministic event IDs, D1 reservation/conflict checks, bounded reconciliation, attendee-free events, and `sendUpdates=none`. Reconciliation retries require both the non-production CRM-write gate and `google_writes_enabled`; uncertain outcomes retain their reservations.
- Reminder, transactional-email, owner-notification, and aggregate-summary flags are independent. The existing scheduler only queues/processes these jobs when CRM writes are enabled and the environment is not production. Actual delivery also requires the server's email configuration; visitor messages retain existing allowlist and live consent validation at send time.
- Admin endpoints remain authenticated. New private inquiry fields are not returned by public CRM routes. Admin appointment views deliberately omit Calendar/provider secrets and identifiers.
- No delete endpoint or retention enforcement was introduced. Retention and deletion require owner approval and a separate reviewed migration/rollback plan.

### Owner approvals still required

1. Review and approve inquiry follow-up states/notes handling and the visible private data fields.
2. Approve schedule defaults and any actual operating hours/closures before public booking is enabled.
3. Approve each notification audience, template, consent basis, recipient, and send path before enabling delivery. This phase does not constitute approval to send visitor or operator email.
4. Decide any retention period and approve a future deletion/erasure design; no period is proposed here.
5. Verify current Google OAuth/Calendar scopes and authorization separately. Phase 2.9.3 records that credentials are absent in this worktree and current validity is unverified; do not treat this health implementation or historical scope report as fresh approval.
6. Review managed-D1 migration parity/rollback before applying migration 0013 remotely. No remote migration was run.

## Phase 2.10 coordination

No Phase 2.10 interface or worktree contract was confirmed during this implementation. The additions are additive under `/api/admin`; public receptionist/CRM APIs and the existing public application contract were not intentionally changed. Phase 2.10 should treat the route table and minimized response shapes above as the proposed admin contract, coordinate migration 0013 ownership before remote application, and preserve the default-off flags and production/provider gates. This handoff does not start Phase 2.9.5 or authorize deployment.

## Synthetic QA artifacts

All screenshots below were captured from a local mock with visibly synthetic records (`example.invalid` addresses); no production/admin API or provider was used. Mobile QA used a 390px-wide viewport and confirmed no page-level horizontal overflow.

- [Receptionist overview — desktop](screenshots/phase-2.9.4-admin-overview-desktop.jpg)
- [Inquiry administration — desktop](screenshots/phase-2.9.4-admin-inquiries-desktop.jpg)
- [Appointments — mobile](screenshots/phase-2.9.4-admin-appointments-mobile.jpg)
- [Availability and scheduling — mobile](screenshots/phase-2.9.4-admin-scheduling-mobile.jpg)

## Validation

The in-memory receptionist tests apply every SQL migration to synthetic SQLite and use mocked Calendar/Resend adapters. Coverage includes admin authentication, private/minimized projections, inquiry audit minimization, schedule exceptions and closures, independent default-off flags, production/provider gates, fixed notification preferences, no-write health states, and preview-only retention, alongside existing idempotency, consent, conflict, DST, and reconciliation regressions.

Validation completed locally: Worker build passed; Worker tests **178/178**; focused receptionist tests **21/21**; root build/validation **296/296**; JavaScript syntax checks and `git diff --check` passed. Aside browser QA covered the receptionist sections; 390px mobile viewport had no horizontal page overflow. Dependency installation used the existing Worker lockfile because `esbuild` was absent in the worktree.

No external provider writes, email sends, managed migrations, or deployment are part of validation.
