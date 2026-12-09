import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAppointmentIcs } from '../../src/ai-nour/receptionist-calendar.js';

const appointment = {
  id: '4f6d9a31-b4d8-4ca5-bb04-1e6cb6c51040',
  startUtc: Date.UTC(2026, 11, 21, 15),
  endUtc: Date.UTC(2026, 11, 21, 15, 20),
  status: 'confirmed',
  meetLink: 'https://meet.google.com/demo-nupa-room',
  email: 'visitor@example.invalid'
};

test('local calendar export contains only a confirmed appointment and validated meeting link', () => {
  const value = buildAppointmentIcs(appointment, { locale: 'en', now: Date.UTC(2026, 11, 9) });
  assert.ok(value);
  assert.match(value, /BEGIN:VCALENDAR\r\n/);
  assert.match(value, /DTSTART:20261221T150000Z/);
  assert.match(value, /DTEND:20261221T152000Z/);
  assert.match(value, /SUMMARY:Meeting with Nour/);
  assert.match(value, /URL:https:\/\/meet\.google\.com\/demo-nupa-room/);
  assert.match(value, /STATUS:CONFIRMED/);
  assert.doesNotMatch(value, /visitor@example\.invalid/);
  assert.equal(value.endsWith('\r\n'), true);
});

test('calendar export is bilingual and excludes unsafe links or unconfirmed operations', () => {
  const value = buildAppointmentIcs({ ...appointment, meetLink: 'https://example.invalid/attacker' }, {
    locale: 'fr',
    now: Date.UTC(2026, 11, 9)
  });
  assert.match(value, /SUMMARY:Rencontre avec Nour/);
  assert.doesNotMatch(value, /URL:/);
  assert.equal(buildAppointmentIcs({ ...appointment, status: 'pending' }), null);
  assert.equal(buildAppointmentIcs({ ...appointment, id: 'not-a-reference' }), null);
});
