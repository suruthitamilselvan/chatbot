const CalendarEvent = require('../models/CalendarEvent');

const WEATHER_CODES = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Rain showers',
  95: 'Thunderstorm',
};

const TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Get current weather conditions for a city.',
      parameters: {
        type: 'object',
        properties: {
          city: { type: 'string', description: 'City name, e.g. Chennai or London' },
        },
        required: ['city'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_web',
      description: 'Look up factual external information or topic summaries.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search topic or question' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_calendar_event',
      description:
        'Schedule a calendar event or study reminder and generate a Google Calendar link.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short event title' },
          startIso: {
            type: 'string',
            description: 'Start date-time in ISO 8601 format, e.g. 2026-12-05T18:00:00Z',
          },
          durationMinutes: {
            type: 'number',
            description: 'Duration in minutes (defaults to 60)',
          },
          description: { type: 'string', description: 'Optional event notes' },
        },
        required: ['title', 'startIso'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_calendar_events',
      description: 'List the user upcoming scheduled calendar events.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
];

function formatGCalDate(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function buildGoogleCalendarUrl({ title, startTime, endTime, description = '' }) {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${formatGCalDate(startTime)}/${formatGCalDate(endTime)}`,
  });
  if (description) params.set('details', description);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcsText(value = '') {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

function buildIcsContent(event) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Koogu AI//Calendar Integration//EN',
    'BEGIN:VEVENT',
    `UID:${event._id}@koogu-ai`,
    `DTSTAMP:${formatGCalDate(new Date())}`,
    `DTSTART:${formatGCalDate(new Date(event.startTime))}`,
    `DTEND:${formatGCalDate(new Date(event.endTime))}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description || '')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

async function fetchWeather({ city }) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    city
  )}&count=1&language=en&format=json`;
  const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(8000) });
  const geoData = await geoRes.json().catch(() => ({}));
  const place = geoData?.results?.[0];
  if (!place) {
    return { error: `Could not find weather location for "${city}".` };
  }

  const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`;
  const wxRes = await fetch(wxUrl, { signal: AbortSignal.timeout(8000) });
  const wxData = await wxRes.json().catch(() => ({}));
  const current = wxData?.current;
  if (!current) {
    return { error: 'Weather data is temporarily unavailable.' };
  }

  return {
    location: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
    temperatureC: current.temperature_2m,
    humidityPercent: current.relative_humidity_2m,
    windSpeedKmh: current.wind_speed_10m,
    condition: WEATHER_CODES[current.weather_code] || 'Clear/Variable',
  };
}

async function searchWeb({ query }) {
  const wikiSearchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
    query
  )}&limit=3&namespace=0&format=json`;
  const res = await fetch(wikiSearchUrl, {
    headers: { 'User-Agent': 'KooguChatbot/1.0' },
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => []);
  const titles = Array.isArray(data?.[1]) ? data[1] : [];
  const urls = Array.isArray(data?.[3]) ? data[3] : [];

  if (titles.length === 0) {
    return { results: [], message: `No encyclopedic matches found for "${query}".` };
  }

  const topTitle = titles[0];
  const summaryRes = await fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`,
    {
      headers: { 'User-Agent': 'KooguChatbot/1.0' },
      signal: AbortSignal.timeout(8000),
    }
  );
  const summaryJson = await summaryRes.json().catch(() => ({}));

  return {
    topResult: {
      title: summaryJson.title || topTitle,
      extract: summaryJson.extract || '',
      url: summaryJson.content_urls?.desktop?.page || urls[0] || '',
    },
    relatedTitles: titles.slice(1),
  };
}

async function createCalendarEvent({ user, title, startIso, durationMinutes = 60, description = '' }) {
  const parsedStart = new Date(startIso);
  if (Number.isNaN(parsedStart.getTime())) {
    return { error: 'Invalid start date/time. Please provide an ISO 8601 timestamp.' };
  }

  const mins = Math.min(Math.max(Number(durationMinutes) || 60, 5), 480);
  const parsedEnd = new Date(parsedStart.getTime() + mins * 60 * 1000);
  const cleanTitle = (title || 'Scheduled Reminder').trim().slice(0, 160);
  const cleanDescription = (description || '').trim().slice(0, 1000);
  const googleCalendarUrl = buildGoogleCalendarUrl({
    title: cleanTitle,
    startTime: parsedStart,
    endTime: parsedEnd,
    description: cleanDescription,
  });

  const event = await CalendarEvent.create({
    userId: user._id,
    title: cleanTitle,
    description: cleanDescription,
    startTime: parsedStart,
    endTime: parsedEnd,
    googleCalendarUrl,
  });

  const webhookUrl = user.preferences?.webhookUrl;
  if (webhookUrl) {
    fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'calendar.created',
        title: event.title,
        startTime: event.startTime,
        endTime: event.endTime,
        description: event.description,
        googleCalendarUrl: event.googleCalendarUrl,
      }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  }

  return {
    eventId: event._id.toString(),
    title: event.title,
    startTime: event.startTime.toISOString(),
    endTime: event.endTime.toISOString(),
    googleCalendarUrl: event.googleCalendarUrl,
  };
}

async function listCalendarEvents({ user }) {
  const events = await CalendarEvent.find({ userId: user._id })
    .sort({ startTime: 1 })
    .limit(10)
    .lean();

  return {
    events: events.map((ev) => ({
      id: ev._id.toString(),
      title: ev.title,
      startTime: new Date(ev.startTime).toISOString(),
      endTime: new Date(ev.endTime).toISOString(),
      googleCalendarUrl: ev.googleCalendarUrl,
    })),
  };
}

async function executeToolCall({ name, args, user }) {
  try {
    if (name === 'get_weather') return await fetchWeather(args || {});
    if (name === 'search_web') return await searchWeb(args || {});
    if (name === 'create_calendar_event') return await createCalendarEvent({ user, ...(args || {}) });
    if (name === 'list_calendar_events') return await listCalendarEvents({ user });
    return { error: `Unknown tool: ${name}` };
  } catch (err) {
    return { error: err.message || 'External integration request failed.' };
  }
}

module.exports = {
  TOOL_DEFINITIONS,
  buildGoogleCalendarUrl,
  buildIcsContent,
  executeToolCall,
};
