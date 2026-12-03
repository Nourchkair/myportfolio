export function createCalendarAdapter({ auth, calendarId }) {
  if (!calendarId) throw new Error('Google Calendar adapter requires a calendar id');
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}`;

  async function getCalendar() {
    const data = await auth.json(base);
    return { summary: data.summary || null, timeZone: data.timeZone || null, accessRole: data.accessRole || null };
  }

  async function freeBusy(timeMin, timeMax) {
    const data = await auth.json('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ timeMin, timeMax, items: [{ id: calendarId }] })
    });
    const result = data.calendars?.[calendarId];
    if (!Array.isArray(result?.busy) || (result.errors !== undefined && (!Array.isArray(result.errors) || result.errors.length))) throw new Error('Calendar availability is incomplete');
    return result.busy;
  }

  async function createEvent({ id, summary, description, start, end, timeZone = 'America/Toronto', withMeet = true, attendees = [] }) {
    const guests = attendees.map((email) => ({ email })).filter((item) => item.email);
    const body = {
      ...(id ? { id } : {}),
      summary,
      description,
      start: { dateTime: start, timeZone },
      end: { dateTime: end, timeZone },
      ...(guests.length ? { attendees: guests } : {}),
      ...(withMeet ? {
        conferenceData: {
          createRequest: {
            requestId: id || crypto.randomUUID(),
            conferenceSolutionKey: { type: 'hangoutsMeet' }
          }
        }
      } : {})
    };
    const sendUpdates = guests.length ? 'all' : 'none';
    const data = await auth.json(`${base}/events?conferenceDataVersion=1&sendUpdates=${sendUpdates}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
    return {
      id: data.id,
      htmlLink: data.htmlLink || null,
      meetLink: data.hangoutLink || data.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === 'video')?.uri || null,
      start: data.start,
      end: data.end
    };
  }

  async function reschedule(id, start, end, timeZone = 'America/Toronto', { sendUpdates = 'none' } = {}) {
    return auth.json(`${base}/events/${encodeURIComponent(id)}?sendUpdates=${sendUpdates}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ start: { dateTime: start, timeZone }, end: { dateTime: end, timeZone } })
    });
  }

  async function cancel(id, { sendUpdates = 'none', strict = false } = {}) {
    const response = await auth.request(`${base}/events/${encodeURIComponent(id)}?sendUpdates=${sendUpdates}`, { method: 'DELETE' });
    if (!(strict ? [200, 204] : [200, 204, 404, 410]).includes(response.status)) {
      throw new Error(`Calendar cancel failed with HTTP ${response.status}`);
    }
    return true;
  }

  async function listUpcoming(limit = 10) {
    const timeMin = new Date().toISOString();
    const data = await auth.json(`${base}/events?singleEvents=true&orderBy=startTime&maxResults=${limit}&timeMin=${encodeURIComponent(timeMin)}`);
    return data.items || [];
  }

  return { getCalendar, freeBusy, createEvent, reschedule, cancel, listUpcoming };
}
