const encoder = new TextEncoder();

function escapeIcs(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldLine(value) {
  const lines = [];
  let current = '';
  let length = 0;
  for (const character of value) {
    const width = encoder.encode(character).length;
    if (length + width > 75 && current) {
      lines.push(current);
      current = ' ';
      length = 1;
    }
    current += character;
    length += width;
  }
  if (current) lines.push(current);
  return lines.join('\r\n');
}

function utcStamp(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Invalid calendar invitation time');
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function appointmentCalendarInvite({ booking, attendee, method = 'REQUEST', now = Date.now() }) {
  const startUtc = Number(booking.startUtc);
  const endUtc = Number(booking.endUtc);
  if (!Number.isSafeInteger(startUtc) || !Number.isSafeInteger(endUtc) || endUtc <= startUtc) {
    throw new TypeError('Invalid appointment interval');
  }
  const timezone = String(booking.timezone || 'America/Toronto');
  const uid = `${String(booking.id).replace(/[^a-z0-9-]/gi, '')}@nourchkair.com`;
  const revision = Math.max(0, Number(booking.revision || 1) - 1);
  const cancelled = method === 'CANCEL';
  const description = [
    `Appointment arranged through Nupa (${timezone}).`,
    booking.meetLink ? `Google Meet: ${booking.meetLink}` : ''
  ].filter(Boolean).join('\n');
  const lines = [
    'BEGIN:VCALENDAR', 'PRODID:-//Nour Chkair//Nupa appointments//EN', 'VERSION:2.0',
    'CALSCALE:GREGORIAN', `METHOD:${cancelled ? 'CANCEL' : 'REQUEST'}`,
    'BEGIN:VEVENT', `UID:${escapeIcs(uid)}`, `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(startUtc)}`, `DTEND:${utcStamp(endUtc)}`,
    `SEQUENCE:${Number.isSafeInteger(revision) ? revision : 0}`,
    `SUMMARY:${escapeIcs(cancelled ? 'Cancelled appointment with Nour' : 'Appointment with Nour')}`,
    `DESCRIPTION:${escapeIcs(description)}`, `X-WR-TIMEZONE:${escapeIcs(timezone)}`,
    ...(attendee && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attendee)
      ? [`ATTENDEE:mailto:${attendee}`]
      : []),
    ...(booking.meetLink ? [`URL:${escapeIcs(booking.meetLink)}`] : []),
    ...(cancelled ? ['STATUS:CANCELLED'] : ['STATUS:CONFIRMED']),
    'END:VEVENT', 'END:VCALENDAR'
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function calendarAttachment(booking, attendee, method, now) {
  const text = appointmentCalendarInvite({ booking, attendee, method, now });
  const bytes = encoder.encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return [{ filename: 'nupa-appointment.ics', content: btoa(binary), content_type: 'text/calendar; charset=utf-8; method=' + (method === 'CANCEL' ? 'CANCEL' : 'REQUEST') }];
}
