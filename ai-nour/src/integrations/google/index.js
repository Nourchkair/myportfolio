import { createGoogleAuth } from './auth.js';
import { createSheetsAdapter } from './sheets.js';
import { createCalendarAdapter } from './calendar.js';
import { createDriveAdapter } from './drive.js';
import { createGmailAdapter } from './gmail.js';
import { IntegrationError } from '../errors.js';

export function createGoogleServices(config, fetchImpl = fetch) {
  if (!config.google.configured) {
    return {
      configured: false,
      status: async () => ({ configured: false, ok: false, oauthMode: config.google.oauthMode }),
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
  const calendar = config.google.calendarId ? createCalendarAdapter({ auth, calendarId: config.google.calendarId, allowInvites: config.google.calendarInvitesEnabled }) : null;
  const drive = config.google.backupKey ? createDriveAdapter({
    auth,
    knowledgeFolderId: config.google.knowledgeFolderId,
    backupFolderId: config.google.backupFolderId,
    backupKey: config.google.backupKey,
    fetchImpl
  }) : null;
  const gmail = createGmailAdapter({ auth });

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
      drive: section(driveResult),
      gmail: { configured: false, reason: 'not used by the approved receptionist flow' }
    };
    statusAt = Date.now();
    return statusCache;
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
      const start = new Date(Date.now() + 30 * 86_400_000);
      start.setUTCHours(15, 0, 0, 0);
      const end = new Date(start.getTime() + 15 * 60_000);
      if (!calendar) throw new IntegrationError('CALENDAR_NOT_CONFIGURED', 'Calendar is not configured');
      const event = await calendar.createEvent({
        summary: 'Nupa synthetic — delete me',
        description: 'Synthetic Phase 1 test. No attendees.',
        start: start.toISOString(),
        end: end.toISOString(),
        timeZone: 'America/Toronto',
        withMeet: true
      });
      let cancelled = false;
      if (event.id) cancelled = await calendar.cancel(event.id);
      results.calendar = { ok: Boolean(event.id && event.meetLink && cancelled), meetLinkPresent: Boolean(event.meetLink), cancelled };
    } catch (error) {
      results.calendar = { ok: false, error: error?.code || error?.message || 'CALENDAR_TEST_FAILED' };
    }
    try {
      if (!drive) throw new IntegrationError('DRIVE_NOT_CONFIGURED', 'Drive is not configured');
      results.drive = { ok: true, ...(await drive.backupRoundTripTest()) };
    } catch (error) {
      results.drive = { ok: false, error: error?.code || error?.message || 'DRIVE_TEST_FAILED' };
    }
    try {
      results.gmail = { ok: false, error: 'GMAIL_TEST_DISABLED' };
    } catch (error) {
      results.gmail = { ok: false, error: error?.code || error?.message || 'GMAIL_TEST_FAILED' };
    }
    return results;
  }

  async function calendarAuthorized() {
    const token = await auth.tokenInfo();
    return Boolean(calendar && config.google.calendarScopes.every((scope) => token.scopes.includes(scope)));
  }

  return { configured: true, auth, sheets, calendar, drive, gmail, status, syntheticTest, calendarAuthorized };
}
