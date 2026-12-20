// What the readers in status/readers share: fetching a resort's page politely, reading text out of
// its HTML, and turning "running today" into "running now".

/** A page's text (or JSON, with json: true), fetched as the status runner, with a minute to answer. */
export async function get(url, { json = false, headers = {}, method = 'GET' } = {}) {
  const res = await fetch(url, {
    method,
    headers: { 'User-Agent': process.env.LIFTIE_USER_AGENT || 'Pisteur lift status (github.com/jackcballinger/ski-maps)', ...headers },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return json ? res.json() : res.text();
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** The words in a piece of HTML: tags dropped, entities read, spaces squeezed. */
export function text(html) {
  return html.replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#'
      ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : ENTITIES[e.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ').trim();
}

/** Minutes after midnight now in [zone] (or at [date]). */
export function minutesNow(zone, date = new Date()) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date).split(':').map(Number);
  return h * 60 + m;
}

/** "08:30 - 16:00", "8.45am - 4.20pm" or "08:20-16:20" as two "HH:MM" times, or null. */
export function hours(s) {
  const t = '(\\d{1,2})[:.](\\d{2})\\s*([ap]\\.?m\\.?)?';
  const m = String(s ?? '').match(new RegExp(`${t}\\s*[-–]\\s*${t}`, 'i'));
  if (!m) return null;
  const hhmm = (h, mm, ap) => {
    let hour = Number(h) % (ap ? 12 : 24);
    if (ap && /^p/i.test(ap)) hour += 12;
    return `${String(hour).padStart(2, '0')}:${mm}`;
  };
  return [hhmm(m[1], m[2], m[3]), hhmm(m[4], m[5], m[6])];
}

const mins = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/**
 * A lift as the app wants it. Resorts' pages say "open" all day for a lift running today, so an
 * open lift is "scheduled" before its hours and "closed" after them, at [now] (minutes after midnight,
 * resort time). A lift given no hours is taken to keep a usual skiing day, 08:30 to 16:30. A closing
 * time before the opening time is after midnight.
 */
export function lift(name, status, { hours: h = null, type = null, now }) {
  const [opens, closes] = h ? h.map(mins) : [8 * 60 + 30, 16 * 60 + 30];
  const overnight = closes < opens;
  let state = status;
  if (status === 'open') {
    if (overnight ? (now >= closes && now < opens) : now >= closes) state = 'closed';
    else if (now < opens && !(overnight && now < closes)) state = 'scheduled';
  }
  return { name, status: state, lift_type: type || null, opening_time: h?.[0] ?? null, closing_time: h?.[1] ?? null };
}

/**
 * A lift's name without the code the resort numbers it by ("A1 Hahnenkammbahn", "D1b Reiterkogel II"):
 * piste maps, and so the app's map, name it without.
 */
export const uncoded = name => name.replace(/^[A-Z]{1,2}\d{1,2}[a-z]?\s+(?=\S)/, '');

/** Each name once: a lift listed twice (on two tabs of a page) keeps the more open of its states. */
export function unique(lifts) {
  const rank = { open: 0, scheduled: 1, on_hold: 2, closed: 3 };
  const by = new Map();
  for (const l of lifts) { const k = l.name.toLowerCase(); const known = by.get(k); if (!known || rank[l.status] < rank[known.status]) by.set(k, l); }
  return [...by.values()];
}

/**
 * Lifts the resort's page names differently from the map (OpenStreetMap), renamed as sources.json's
 * "aliases" say: { "page name": "map name" }, or a list of names for a lift the map draws in sections
 * ("Silvrettabahn": ["Silvrettabahn I", "Silvrettabahn II"]), each then given the lift's state.
 */
export function aliased(lifts, aliases) {
  if (!aliases) return lifts;
  return lifts.flatMap(l => [].concat(aliases[l.name] ?? l.name).map(name => ({ ...l, name })));
}
