import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { googleSyntheticWritesAllowed } from '../src/controls/google-synthetic.js';

test('production defaults use a ten-minute Live session and conservative reservation', () => {
  const config = loadConfig({
    APP_ENV: 'test',
    PROTOTYPE_ACCESS_KEY: 'test-key',
    ADMIN_TOKEN: 'test-admin',
    GEMINI_API_KEY: 'test-gemini'
  });
  assert.equal(config.textProvider, 'gemini');
  assert.equal(config.liveProvider, 'gemini');
  assert.equal(config.textModel, 'gemini-flash-lite-latest');
  assert.equal(config.liveModel, 'gemini-3.8-live');
  assert.equal(config.liveVoice, 'Sadachbia');
  assert.equal(config.limits.liveSessionSeconds, 600);
  assert.equal(config.limits.maxLiveSessionSeconds, 600);
  assert.equal(config.limits.liveTokenReservationPerMinuteUsdMicros, 30000);
  assert.equal(config.limits.liveTokenHoldMs, 900_000);
  assert.equal(config.limits.liveContextTriggerTokens, 32_000);
  assert.equal(config.limits.liveContextTargetTokens, 16_000);
  assert.equal(config.limits.liveInputTpmTierLimit, 150_000);
  assert.equal(config.limits.liveInputTpmSoftLimit, 100_000);
  assert.equal(config.limits.liveInputTpmHardLimit, 125_000);
  assert.equal(config.caps.dailyUsdMicros, 2_000_000);
  assert.equal(config.caps.monthlyUsdMicros, 15_000_000);
});

test('daily Live-token limit treats zero as unlimited', () => {
  const config = loadConfig({
    APP_ENV: 'test',
    PROTOTYPE_ACCESS_KEY: 'test-key',
    ADMIN_TOKEN: 'test-admin',
    GEMINI_API_KEY: 'test-gemini',
    MAX_LIVE_TOKENS_PER_DAY: '0'
  });
  assert.equal(config.limits.maxLiveTokensPerDay, 0);
});

test('development may start without a prototype access key; test and production may not', () => {
  const base = { ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini' };
  assert.doesNotThrow(() => loadConfig({ ...base, APP_ENV: 'development' }));
  assert.throws(() => loadConfig({ ...base, APP_ENV: 'test' }), /PROTOTYPE_ACCESS_KEY/);
  assert.throws(() => loadConfig({ ...base, APP_ENV: 'production' }), /PROTOTYPE_ACCESS_KEY/);
});

test('Calendar attendee invitations default off and OAuth mode defaults to External Testing', () => {
  const config = loadConfig({
    APP_ENV: 'test', PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini'
  });
  assert.equal(config.google.calendarInvitesEnabled, false);
  assert.equal(config.google.oauthMode, 'external-testing');
  assert.equal(config.google.multiCalendarAvailabilityEnabled, false);
  assert.deepEqual(config.google.calendarScopes, [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.events.freebusy'
  ]);
  assert.deepEqual(config.google.oauthScopes, [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.events.freebusy',
    'https://www.googleapis.com/auth/drive.file'
  ]);
  assert.equal(config.google.allowSyntheticWrites, false);
  assert.equal(config.google.allowProductionSyntheticWrites, false);
});

test('Calendar availability IDs are a deduplicated comma-separated list independent of the write calendar', () => {
  const config = loadConfig({
    APP_ENV: 'test', PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini',
    GOOGLE_CALENDAR_ID: 'booking-calendar',
    GOOGLE_MULTI_CALENDAR_AVAILABILITY_ENABLED: 'true',
    GOOGLE_CALENDAR_AVAILABILITY_IDS: 'personal-calendar, work-calendar,personal-calendar'
  });
  assert.equal(config.google.calendarId, 'booking-calendar');
  assert.equal(config.google.multiCalendarAvailabilityEnabled, true);
  assert.deepEqual(config.google.calendarAvailabilityIds, ['personal-calendar', 'work-calendar']);
  const singleCalendar = loadConfig({
    APP_ENV: 'test', PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini',
    GOOGLE_CALENDAR_ID: 'booking-calendar',
    GOOGLE_CALENDAR_AVAILABILITY_IDS: 'personal-calendar,work-calendar'
  });
  assert.deepEqual(singleCalendar.google.calendarAvailabilityIds, ['booking-calendar']);
  const fallback = loadConfig({
    APP_ENV: 'test', PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini',
    GOOGLE_CALENDAR_ID: 'booking-calendar'
  });
  assert.deepEqual(fallback.google.calendarAvailabilityIds, ['booking-calendar']);
});

test('transactional visitor email has no recipient allowlist and internal email uses the configured owner address', () => {
  const config = loadConfig({
    APP_ENV: 'test',
    PROTOTYPE_ACCESS_KEY: 'test-key',
    ADMIN_TOKEN: 'test-admin',
    GEMINI_API_KEY: 'test-gemini',
    EMAIL_INTERNAL_TO: 'nourchkair@gmail.com',
    RECEPTIONIST_APPROVED_VISITORS: 'one@example.com'
  });
  assert.equal(config.email.internalTo, 'nourchkair@gmail.com');
  assert.equal(Object.hasOwn(config.email, 'approvedVisitors'), false);
});

test('email provider is Resend by default; Gmail is rejected and mock is non-production only', () => {
  const base = { PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini' };
  const defaults = loadConfig({ ...base, APP_ENV: 'test' });
  assert.equal(defaults.email.provider, 'resend');
  assert.equal(defaults.email.queueTestEnabled, false);
  assert.equal(defaults.email.queueTestToken, '');
  assert.equal(defaults.google.oauthHandoffEnabled, false);
  assert.equal(loadConfig({ ...base, APP_ENV: 'test', EMAIL_PROVIDER: 'mock' }).email.provider, 'mock');
  assert.throws(
    () => loadConfig({ ...base, APP_ENV: 'production', EMAIL_PROVIDER: 'gmail-draft' }),
    /Gmail is not supported/
  );
  assert.throws(
    () => loadConfig({ ...base, APP_ENV: 'production', EMAIL_PROVIDER: 'mock' }),
    /not allowed in production/
  );
});

test('standalone public Contact workflows are disabled unless explicitly enabled', () => {
  const base = { APP_ENV: 'production', PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini' };
  assert.equal(loadConfig(base).publicContactEnabled, false);
  assert.equal(loadConfig({ ...base, PUBLIC_CONTACT_ENABLED: 'true' }).publicContactEnabled, true);
});

test('production Google synthetic writes require both explicit, temporary gates', () => {
  const base = { APP_ENV: 'production', PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini' };
  const defaults = loadConfig(base);
  assert.equal(googleSyntheticWritesAllowed(defaults), false);

  const onlyGenericGate = loadConfig({ ...base, ALLOW_SYNTHETIC_WRITES: 'true' });
  assert.equal(googleSyntheticWritesAllowed(onlyGenericGate), false);

  const onlyProductionGate = loadConfig({ ...base, ALLOW_PRODUCTION_SYNTHETIC_WRITES: 'true' });
  assert.equal(googleSyntheticWritesAllowed(onlyProductionGate), false);

  const bothGates = loadConfig({ ...base, ALLOW_SYNTHETIC_WRITES: 'true', ALLOW_PRODUCTION_SYNTHETIC_WRITES: 'true' });
  assert.equal(googleSyntheticWritesAllowed(bothGates), true);

  const development = loadConfig({ ...base, APP_ENV: 'test', ALLOW_SYNTHETIC_WRITES: 'true' });
  assert.equal(googleSyntheticWritesAllowed(development), true);
});
