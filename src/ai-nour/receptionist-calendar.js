function icsText(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function icsDate(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildAppointmentIcs(appointment, { locale = 'en', now = Date.now() } = {}) {
  if (!appointment || appointment.status !== 'confirmed'
    || typeof appointment.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(appointment.id)) return null;
  const start = Number(appointment.startUtc);
  const end = Number(appointment.endUtc);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start) return null;
  const startsAt = icsDate(start);
  const endsAt = icsDate(end);
  const stampedAt = icsDate(now);
  if (!startsAt || !endsAt || !stampedAt) return null;
  const title = locale === 'fr' ? 'Rencontre avec Nour' : 'Meeting with Nour';
  const safeMeetLink = typeof appointment.meetLink === 'string'
    && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/.test(appointment.meetLink)
    ? appointment.meetLink : null;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nour Chkair//Nupa//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${appointment.id}@nourchkair.com`,
    `DTSTAMP:${stampedAt}`,
    `DTSTART:${startsAt}`,
    `DTEND:${endsAt}`,
    `SUMMARY:${icsText(title)}`,
    'STATUS:CONFIRMED',
    ...(safeMeetLink ? [`URL:${safeMeetLink}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].join('\r\n');
}
