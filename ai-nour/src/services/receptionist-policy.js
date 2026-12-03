import { badRequest, unavailable } from '../http/errors.js';

export const DAY = 86_400_000;
export const SCOPES = ['store', 'contact', 'transactional_email', 'followup'];
export const DEFAULT_POLICY = Object.freeze({
  durationMinutes: 20, weekdays: [1, 2, 3, 4, 5], opens: '09:00', closes: '17:00',
  timezone: 'America/Toronto', noticeHours: 24, bufferMinutes: 15, horizonDays: 14,
  meet: true, inquiryNotice: true, bookingNotice: true, rescheduleNotice: true,
  cancelNotice: true, dailySummary: true, selfService: true, retentionDays: null
});

export function object(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((k) => !keys.includes(k))) {
    throw badRequest('Invalid fields');
  }
  return value;
}

export function validatePolicy(input) {
  const p = { ...DEFAULT_POLICY, ...object(input, Object.keys(DEFAULT_POLICY)) };
  for (const [k, min, max] of [['durationMinutes', 5, 120], ['noticeHours', 1, 168], ['bufferMinutes', 0, 120], ['horizonDays', 1, 30], ['retentionDays', 1, 3650]]) {
    if (k === 'retentionDays' && p[k] === null) continue;
    if (!Number.isInteger(p[k]) || p[k] < min || p[k] > max) throw badRequest(`Invalid ${k}`);
  }
  if (p.noticeHours >= p.horizonDays * 24) throw badRequest('Notice must be shorter than the booking horizon');
  if (!Array.isArray(p.weekdays) || !p.weekdays.length || p.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6) || new Set(p.weekdays).size !== p.weekdays.length) throw badRequest('Invalid weekdays');
  for (const k of ['opens', 'closes']) if (typeof p[k] !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p[k])) throw badRequest(`Invalid ${k}`);
  const minute = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  if (minute(p.closes) - minute(p.opens) < p.durationMinutes) throw badRequest('Invalid business hours');
  if (typeof p.timezone !== 'string' || !/^[A-Za-z][A-Za-z_+\-/0-9]{0,63}$/.test(p.timezone)) throw badRequest('Invalid timezone');
  try { new Intl.DateTimeFormat('en', { timeZone: p.timezone }); } catch { throw badRequest('Invalid timezone'); }
  for (const k of Object.keys(p).filter((key) => typeof DEFAULT_POLICY[key] === 'boolean')) if (typeof p[k] !== 'boolean') throw badRequest(`Invalid ${k}`);
  return p;
}

export async function readPolicy(db) {
  const raw = await db.getControl('receptionist_policy');
  try { return validatePolicy(raw === undefined ? {} : JSON.parse(raw)); } catch { throw unavailable('Receptionist settings unavailable'); }
}

export function localParts(time, timezone) {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return Object.fromEntries(format.formatToParts(time).map(({ type, value }) => [type, value]));
}

export function validateSlot(start, end, policy, now) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start % 60_000 || end - start !== policy.durationMinutes * 60_000 || start < now + policy.noticeHours * 3_600_000 || end > now + policy.horizonDays * DAY) throw badRequest('Time does not match the booking window');
  const a = localParts(start, policy.timezone);
  const b = localParts(end, policy.timezone);
  if (a.year !== b.year || a.month !== b.month || a.day !== b.day || !policy.weekdays.includes(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(a.weekday)) || `${a.hour}:${a.minute}` < policy.opens || `${b.hour}:${b.minute}` > policy.closes || `${b.hour}:${b.minute}` <= `${a.hour}:${a.minute}`) throw badRequest('Time is outside business hours');
}
