import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

test('production defaults use a ten-minute Live session and conservative reservation', () => {
  const config = loadConfig({
    APP_ENV: 'test',
    PROTOTYPE_ACCESS_KEY: 'test-key',
    ADMIN_TOKEN: 'test-admin',
    GEMINI_API_KEY: 'test-gemini',
    LIVE_SESSION_SECONDS: '600',
    MAX_LIVE_SESSION_SECONDS: '600',
    LIVE_TOKEN_RESERVATION_PER_MINUTE_USD_MICROS: '30000',
    LIVE_TOKEN_HOLD_SECONDS: '900'
  });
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

test('Calendar attendee invitations default off and OAuth mode defaults to External Testing', () => {
  const config = loadConfig({
    APP_ENV: 'test', PROTOTYPE_ACCESS_KEY: 'test-key', ADMIN_TOKEN: 'test-admin', GEMINI_API_KEY: 'test-gemini'
  });
  assert.equal(config.google.calendarInvitesEnabled, false);
  assert.equal(config.google.oauthMode, 'external-testing');
  assert.deepEqual(config.google.calendarScopes, [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.events.freebusy'
  ]);
});
