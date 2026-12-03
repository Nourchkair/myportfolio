import { badRequest, unavailable } from '../http/errors.js';

export const DAY = 86_400_000;
export const SCOPES = ['store', 'contact', 'transactional_email', 'followup'];
export const DEFAULT_POLICY = Object.freeze({
  durationMinutes: 20, weekdays: [1, 2, 3, 4, 5], opens: '09:00', closes: '17:00',
  timezone: 'America/Toronto', noticeHours: 24, bufferMinutes: 15, horizonDays: 14,
  meet: true, inquiryNotice: true, bookingNotice: true, rescheduleNotice: true,
  cancelNotice: true, dailySummary: true, selfService: true, retentionDays: null,
  bookingSuspended: false, unavailableDates: [], vacationPeriods: [], scheduleExceptions: []
});

export const DEFAULT_NOTIFICATION_PREFERENCES = Object.freeze({
  inquiryImmediate: true, bookingImmediate: true, reschedulingImmediate: true, cancellationImmediate: true,
  remindersEnabled: false, reminderLeadHours: [24, 1], activitySummaryEnabled: true,
  activitySummaryFrequency: 'daily', activitySummaryDay: 1, activitySummaryTime: '09:00',
  activitySummaryTimezone: 'America/Toronto'
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (value) => {
  if (typeof value !== 'string' || !DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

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
  if (!Array.isArray(p.unavailableDates) || p.unavailableDates.length > 90 || p.unavailableDates.some((date) => !validDate(date)) || new Set(p.unavailableDates).size !== p.unavailableDates.length) throw badRequest('Invalid unavailable dates');
  if (!Array.isArray(p.vacationPeriods) || p.vacationPeriods.length > 30 || p.vacationPeriods.some((period) => !period || Object.keys(period).some((key) => !['startDate', 'endDate'].includes(key)) || !validDate(period.startDate) || !validDate(period.endDate) || period.endDate < period.startDate)) throw badRequest('Invalid vacation periods');
  if (!Array.isArray(p.scheduleExceptions) || p.scheduleExceptions.length > 90) throw badRequest('Invalid schedule exceptions');
  const exceptionDates = new Set();
  for (const exception of p.scheduleExceptions) {
    if (!exception || Object.keys(exception).some((key) => !['date', 'closed', 'opens', 'closes'].includes(key)) || !validDate(exception.date) || exceptionDates.has(exception.date) || typeof exception.closed !== 'boolean') throw badRequest('Invalid schedule exception');
    exceptionDates.add(exception.date);
    if (p.unavailableDates.includes(exception.date) || p.vacationPeriods.some((period) => exception.date >= period.startDate && exception.date <= period.endDate)) throw badRequest('Schedule exceptions cannot overlap unavailable dates or vacation periods');
    if (!exception.closed) {
      if (typeof exception.opens !== 'string' || typeof exception.closes !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(exception.opens) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(exception.closes) || minute(exception.closes) - minute(exception.opens) < p.durationMinutes) throw badRequest('Invalid schedule exception hours');
    } else if (exception.opens !== undefined || exception.closes !== undefined) throw badRequest('Closed schedule exceptions cannot include hours');
  }
  return p;
}

export function validateNotificationPreferences(input) {
  const prefs = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...object(input, Object.keys(DEFAULT_NOTIFICATION_PREFERENCES)) };
  for (const key of Object.keys(DEFAULT_NOTIFICATION_PREFERENCES).filter((key) => typeof DEFAULT_NOTIFICATION_PREFERENCES[key] === 'boolean')) {
    if (typeof prefs[key] !== 'boolean') throw badRequest(`Invalid ${key}`);
  }
  if (!Array.isArray(prefs.reminderLeadHours) || prefs.reminderLeadHours.length > 2 || prefs.reminderLeadHours.some((hour) => ![1, 24].includes(hour)) || new Set(prefs.reminderLeadHours).size !== prefs.reminderLeadHours.length) throw badRequest('Reminder lead times must be 1 and/or 24 hours');
  if (!['daily', 'weekly'].includes(prefs.activitySummaryFrequency)) throw badRequest('Invalid activity summary frequency');
  if (!Number.isInteger(prefs.activitySummaryDay) || prefs.activitySummaryDay < 1 || prefs.activitySummaryDay > 7) throw badRequest('Activity summary day must be between 1 and 7');
  if (typeof prefs.activitySummaryTime !== 'string' || !/^(?:[01]\d|2[0-3]):(?:00|10|20|30|40|50)$/.test(prefs.activitySummaryTime)) throw badRequest('Summary time must align to the 10-minute scheduler');
  if (typeof prefs.activitySummaryTimezone !== 'string' || !/^[A-Za-z][A-Za-z_+\-/0-9]{0,63}$/.test(prefs.activitySummaryTimezone)) throw badRequest('Invalid activity summary time zone');
  try { new Intl.DateTimeFormat('en', { timeZone: prefs.activitySummaryTimezone }); } catch { throw badRequest('Invalid activity summary time zone'); }
  return prefs;
}

export async function readNotificationPreferences(db) {
  const raw = await db.getControl('receptionist_notifications');
  try { return validateNotificationPreferences(raw === undefined ? {} : JSON.parse(raw)); } catch { throw unavailable('Receptionist notification settings unavailable'); }
}

export function scheduleForDate(policy, date, weekday) {
  if (policy.bookingSuspended || policy.unavailableDates.includes(date) || policy.vacationPeriods.some((period) => date >= period.startDate && date <= period.endDate)) return null;
  const exception = policy.scheduleExceptions.find((item) => item.date === date);
  if (exception) return exception.closed ? null : { opens: exception.opens, closes: exception.closes };
  return policy.weekdays.includes(weekday) ? { opens: policy.opens, closes: policy.closes } : null;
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
  const date = `${a.year}-${a.month}-${a.day}`;
  const startMinute = Number(a.hour) * 60 + Number(a.minute);
  const hours = scheduleForDate(policy, date, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(a.weekday));
  const opensMinute = hours ? Number(hours.opens.slice(0, 2)) * 60 + Number(hours.opens.slice(3)) : -1;
  if (!hours || a.year !== b.year || a.month !== b.month || a.day !== b.day || (startMinute - opensMinute) % policy.durationMinutes !== 0 || `${a.hour}:${a.minute}` < hours.opens || `${b.hour}:${b.minute}` > hours.closes || `${b.hour}:${b.minute}` <= `${a.hour}:${a.minute}`) throw badRequest('Time is outside business hours or the date is unavailable');
}

export function localSlot(time, timezone) {
  const parts = localParts(time, timezone);
  const offset = new Intl.DateTimeFormat('en', { timeZone: timezone, timeZoneName: 'shortOffset' }).formatToParts(time).find((part) => part.type === 'timeZoneName')?.value || 'UTC';
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday), offset };
}

function offsetAt(time, timezone) {
  const minute = Math.floor(time / 60_000) * 60_000;
  const parts = localParts(minute, timezone);
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute)) - minute;
}

function offsetsForWallDate(year, month, day, timezone) {
  const noon = Date.UTC(year, month - 1, day, 12);
  return new Set([-36, -12, 12, 36].map((hours) => offsetAt(noon + hours * 3_600_000, timezone)));
}

function instantsForWallTime(year, month, day, minuteOfDay, timezone, offsets) {
  const wall = Date.UTC(year, month - 1, day, Math.floor(minuteOfDay / 60), minuteOfDay % 60);
  return [...new Set([...offsets].map((offset) => wall - offset))].filter((instant) => {
    const p = localParts(instant, timezone);
    return Number(p.year) === year && Number(p.month) === month && Number(p.day) === day
      && Number(p.hour) * 60 + Number(p.minute) === minuteOfDay;
  }).sort((a, b) => a - b);
}

export function candidateStarts(fromUtc, toUtc, policy) {
  const dates = new Map();
  for (let time = fromUtc - 12 * 3_600_000; time <= toUtc + 12 * 3_600_000; time += 12 * 3_600_000) {
    const p = localParts(time, policy.timezone);
    dates.set(`${p.year}-${p.month}-${p.day}`, { year: Number(p.year), month: Number(p.month), day: Number(p.day), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) });
  }
  const starts = [];
  for (const date of dates.values()) {
    const dateText = `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
    const hours = scheduleForDate(policy, dateText, date.weekday);
    if (!hours) continue;
    const open = Number(hours.opens.slice(0, 2)) * 60 + Number(hours.opens.slice(3));
    const close = Number(hours.closes.slice(0, 2)) * 60 + Number(hours.closes.slice(3));
    const offsets = offsetsForWallDate(date.year, date.month, date.day, policy.timezone);
    for (let minute = open; minute + policy.durationMinutes <= close; minute += policy.durationMinutes) {
      for (const instant of instantsForWallTime(date.year, date.month, date.day, minute, policy.timezone, offsets)) {
        if (instant >= fromUtc && instant + policy.durationMinutes * 60_000 <= toUtc) starts.push(instant);
      }
    }
  }
  return [...new Set(starts)].sort((a, b) => a - b);
}
