import { createGoogleAuth } from './auth.js';
import { createSheetsAdapter } from './sheets.js';
import { createCalendarAdapter } from './calendar.js';
import { createDriveAdapter } from './drive.js';
import { IntegrationError } from '../errors.js';

export function createGoogleServices(config, fetchImpl = fetch) {
  if (!config.google.configured) {
    return {
      configured: false,
      status: async () => ({ configured: false, ok: false, oauthMode: config.google.oauthMode }),
      statusSnapshot: async () => ({ configured: false, checked: false, oauthMode: config.google.oauthMode }),
      syntheticTest: async () => { throw new IntegrationError('GOOGLE_NOT_CONFIGURED', 'Google integration is not configured'); }
    };
  }

  const auth = createGoogleAuth({
    clientId: config.google.clientId,
    clientSecret: config.google.clientSecret,
    refreshToken: config.google.refreshToken,
    fetchImpl
  });
  const sheets = config.google.spreadsheetId ? createSheetsAdapter({ auth, spreadsheetId: config.google.spreadsheetId }) : null;
  const calendar = config.google.calendarId ? createCalendarAdapter({
    auth,
    calendarId: config.google.calendarId,
    calendarAvailabilityIds: config.google.calendarAvailabilityIds,
    allowInvites: config.google.calendarInvitesEnabled
  }) : null;
  const drive = config.google.backupKey ? createDriveAdapter({
    auth,
    knowledgeFolderId: config.google.knowledgeFolderId,
    backupFolderId: config.google.backupFolderId,
    backupKey: config.google.backupKey,
    fetchImpl
  }) : null;
  let statusCache = null;
  let statusAt = 0;

  async function status({ force = false } = {}) {
    if (!force && statusCache && Date.now() - statusAt < 60_000) return statusCache;
    const [token, sheetsResult, calendarResult, driveResult] = await Promise.allSettled([
      auth.tokenInfo(),
      sheets ? sheets.meta() : Promise.reject(new IntegrationError('SHEETS_NOT_CONFIGURED', 'Sheets are not configured')),
      calendar ? calendar.freeBusy(new Date().toISOString(), new Date(Date.now() + 60_000).toISOString()) : Promise.reject(new IntegrationError('CALENDAR_NOT_CONFIGURED', 'Calendar is not configured')),
      drive ? drive.status() : Promise.reject(new IntegrationError('DRIVE_NOT_CONFIGURED', 'Drive is not configured'))
    ]);
    const section = (result, extra = {}) => result.status === 'fulfilled'
      ? { ok: true, ...extra, ...(result.value || {}) }
      : { ok: false, error: result.reason?.code || 'INTEGRATION_ERROR' };
    const grantedScopes = token.status === 'fulfilled' ? token.value.scopes : [];
    const missingCalendarScopes = config.google.calendarScopes.filter((scope) => !grantedScopes.includes(scope));
    statusCache = {
      configured: true,
      ok: token.status === 'fulfilled',
      oauthMode: config.google.oauthMode,
      token: token.status === 'fulfilled' ? { ok: true, scopes: token.value.scopes, expiresAt: token.value.expiresAt } : { ok: false, error: token.reason?.code || 'TOKEN_ERROR' },
      sheets: section(sheetsResult),
      calendar: calendarResult.status === 'fulfilled' ? { ok: true, availabilityCheck: 'passed', eventDetailsExposed: false } : { ok: false, error: calendarResult.reason?.code || 'CALENDAR_ERROR' },
      calendarAuthorization: { ok: Boolean(calendar && token.status === 'fulfilled' && missingCalendarScopes.length === 0), requiredScopes: config.google.calendarScopes, missingScopes: missingCalendarScopes },
      drive: section(driveResult)
    };
    statusAt = Date.now();
    return statusCache;
  }

  async function statusSnapshot() {
    if (!statusCache) return { configured: true, checked: false, oauthMode: config.google.oauthMode };
    return {
      ...statusCache,
      checked: true,
      checkedAt: statusAt,
      ageMs: Math.max(0, Date.now() - statusAt)
    };
  }

  async function syntheticTest() {
    const results = {};
    try {
      if (!sheets) throw new IntegrationError('SHEETS_NOT_CONFIGURED', 'Sheets are not configured');
      results.sheets = await sheets.syntheticRoundTrip();
    } catch (error) {
      results.sheets = { ok: false, error: error?.code || error?.message || 'SHEETS_TEST_FAILED' };
    }
    try {
      if (!calendar) throw new IntegrationError('CALENDAR_NOT_CONFIGURED', 'Calendar is not configured');
      let start = null;
      let end = null;
      for (let dayOffset = 30; dayOffset < 37; dayOffset += 1) {
        const candidateStart = new Date(Date.now() + dayOffset * 86_400_000);
        candidateStart.setUTCHours(15, 0, 0, 0);
        const candidateEnd = new Date(candidateStart.getTime() + 15 * 60_000);
        const paddedStart = new Date(candidateStart.getTime() - 15 * 60_000);
        // Include both the original and rescheduled test event, plus their buffers.
        const paddedEnd = new Date(candidateEnd.getTime() + 30 * 60_000);
        const busy = await calendar.freeBusy(
          paddedStart.toISOString(),
          paddedEnd.toISOString()
        );
        if (!busy.some((item) => Date.parse(item.start) < paddedEnd.getTime()
          && Date.parse(item.end) > paddedStart.getTime())) {
          start = candidateStart;
          end = candidateEnd;
          break;
        }
      }
      if (!start || !end) throw new IntegrationError('CALENDAR_SYNTHETIC_SLOT_BUSY', 'No clear synthetic Calendar test slot was found');
      let eventId = null;
      let cancelled = false;
      let rescheduled = false;
      try {
        const event = await calendar.createEvent({
          summary: 'Nupa synthetic integration smoke test',
          description: 'Synthetic integration test. No attendees; Meet link is created for verification, then the event is cancelled.',
          start: start.toISOString(),
          end: end.toISOString(),
          timeZone: 'America/Toronto',
          withMeet: true,
          attendees: []
        });
        eventId = event.id;
        if (!eventId || !event.meetLink || event.conferenceStatus === 'pending') {
          throw new IntegrationError('CALENDAR_SYNTHETIC_CREATE_UNVERIFIED', 'Synthetic Calendar event or Meet creation was not confirmed');
        }
        const created = await calendar.getEvent(eventId);
        if (created.status !== 'confirmed' || !created.meetLink || created.conferenceStatus === 'pending') {
          throw new IntegrationError('CALENDAR_SYNTHETIC_CREATE_UNVERIFIED', 'Synthetic Calendar event or Meet was not readable after creation');
        }

        const movedStart = new Date(start.getTime() + 15 * 60_000);
        const movedEnd = new Date(end.getTime() + 15 * 60_000);
        const moved = await calendar.reschedule(eventId, movedStart.toISOString(), movedEnd.toISOString(), 'America/Toronto');
        const verifiedMove = await calendar.getEvent(eventId);
        const observedStart = Date.parse(verifiedMove.start?.dateTime || verifiedMove.start || '');
        rescheduled = Boolean(moved.id === eventId && verifiedMove.status === 'confirmed'
          && observedStart === movedStart.getTime() && verifiedMove.meetLink);
        if (!rescheduled) throw new IntegrationError('CALENDAR_SYNTHETIC_RESCHEDULE_UNVERIFIED', 'Synthetic Calendar event or Meet reschedule was not confirmed');

        cancelled = await calendar.cancel(eventId, { strict: true });
        results.calendar = { ok: Boolean(cancelled), created: true, rescheduled, cancelled, attendees: false, meetLinkCreated: true };
      } catch (error) {
        if (eventId && !cancelled) {
          try { cancelled = await calendar.cancel(eventId); } catch {}
        }
        throw error;
      }
    } catch (error) {
      results.calendar = { ok: false, error: error?.code || 'CALENDAR_TEST_FAILED' };
    }
    return results;
  }

  async function calendarAuthorized() {
    const token = await auth.tokenInfo();
    return Boolean(calendar && config.google.calendarScopes.every((scope) => token.scopes.includes(scope)));
  }

  return { configured: true, auth, sheets, calendar, drive, status, statusSnapshot, syntheticTest, calendarAuthorized };
}
