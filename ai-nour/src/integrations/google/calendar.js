export function createCalendarAdapter({ auth, calendarId, calendarAvailabilityIds, allowInvites = false }) {
  if (!calendarId) throw new Error('Google Calendar adapter requires a calendar id');
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}`;
  const availabilityIds = [...new Set((Array.isArray(calendarAvailabilityIds) ? calendarAvailabilityIds : [calendarId])
    .filter((id) => typeof id === 'string').map((id) => id.trim()).filter(Boolean))];
  if (!availabilityIds.length) throw new Error('Google Calendar adapter requires at least one availability calendar id');

  async function freeBusy(timeMin, timeMax) {
    const data = await auth.json('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ timeMin, timeMax, items: availabilityIds.map((id) => ({ id })) })
    });
    const busy = [];
    for (const id of availabilityIds) {
      const result = data.calendars?.[id];
      if (!Array.isArray(result?.busy) || (result.errors !== undefined && (!Array.isArray(result.errors) || result.errors.length))) throw new Error('Calendar availability is incomplete');
      if (result.busy.some((slot) => !Number.isFinite(Date.parse(slot.start)) || !Number.isFinite(Date.parse(slot.end)) || Date.parse(slot.end) <= Date.parse(slot.start))) throw new Error('Calendar availability is invalid');
      busy.push(...result.busy.map(({ start, end }) => ({ start, end })));
    }
    return busy.sort((left, right) => Date.parse(left.start) - Date.parse(right.start));
  }

  async function createEvent({ id, summary, description, start, end, timeZone = 'America/Toronto', withMeet = true, attendees = [] }) {
    const guests = attendees.map((email) => ({ email })).filter((item) => item.email);
    if (guests.length && !allowInvites) throw new Error('Calendar attendee invitations are disabled');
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
      meetLink: data.hangoutLink || data.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === 'video')?.uri || null,
      conferenceStatus: data.conferenceData?.createRequest?.status?.statusCode || 'success',
      status: data.status || null,
      start: data.start,
      end: data.end
    };
  }

  async function getEvent(id) {
    const data = await auth.json(`${base}/events/${encodeURIComponent(id)}?fields=id,status,start,end,hangoutLink,conferenceData,updated`);
    return {
      id: data.id || null,
      status: data.status || null,
      start: data.start || null,
      end: data.end || null,
      meetLink: data.hangoutLink || data.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === 'video')?.uri || null,
      conferenceStatus: data.conferenceData?.createRequest?.status?.statusCode || null,
      updated: data.updated || null
    };
  }

  async function requestMeet(id, requestId) {
    const data = await auth.json(`${base}/events/${encodeURIComponent(id)}?conferenceDataVersion=1&sendUpdates=none&fields=id,status,start,end,hangoutLink,conferenceData,updated`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ conferenceData: { createRequest: { requestId, conferenceSolutionKey: { type: 'hangoutsMeet' } } } })
    });
    return { id: data.id || null, status: data.status || null, start: data.start || null, end: data.end || null, meetLink: data.hangoutLink || data.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === 'video')?.uri || null, conferenceStatus: data.conferenceData?.createRequest?.status?.statusCode || null };
  }

  async function findEvent(id) {
    try { return { found: true, event: await getEvent(id) }; }
    catch (error) {
      if ([404, 410].includes(error?.details?.providerStatus) || error?.details?.error === 'notFound' || [404, 410].includes(error?.status)) return { found: false, event: null };
      throw error;
    }
  }

  async function reschedule(id, start, end, timeZone = 'America/Toronto', { sendUpdates = 'none' } = {}) {
    if (sendUpdates !== 'none' && !allowInvites) throw new Error('Calendar attendee invitations are disabled');
    const data = await auth.json(`${base}/events/${encodeURIComponent(id)}?sendUpdates=${sendUpdates}&fields=id,status,start,end,hangoutLink,conferenceData,updated`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ start: { dateTime: start, timeZone }, end: { dateTime: end, timeZone } })
    });
    return { id: data.id || null, status: data.status || null, start: data.start || null, end: data.end || null, meetLink: data.hangoutLink || data.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === 'video')?.uri || null, conferenceStatus: data.conferenceData?.createRequest?.status?.statusCode || null, updated: data.updated || null };
  }

  async function cancel(id, { sendUpdates = 'none', strict = false } = {}) {
    if (sendUpdates !== 'none' && !allowInvites) throw new Error('Calendar attendee invitations are disabled');
    const response = await auth.request(`${base}/events/${encodeURIComponent(id)}?sendUpdates=${sendUpdates}`, { method: 'DELETE' });
    if (!(strict ? [200, 204] : [200, 204, 404, 410]).includes(response.status)) {
      throw new Error(`Calendar cancel failed with HTTP ${response.status}`);
    }
    return true;
  }

  return { freeBusy, createEvent, getEvent, findEvent, requestMeet, reschedule, cancel };
}
