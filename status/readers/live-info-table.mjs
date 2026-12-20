// Reads a resort site's "live info" lift table: the one Ski Arlberg's site (skiarlberg.at) fills by
// asking itself for /<lang>/live-info/table/lifts?regionId=… and getting the rows back as HTML.
//
// In sources.json: { "reader": "live-info-table", "site": "https://www.skiarlberg.at", "region": 3 }
//
// Each row names the lift, says "open" or "closed" and gives its hours ("08:30 - 16:00"). "Open" there
// means running today, all day long, so it's turned into what it is now (in the resort's time zone):
// not yet open before its hours, closed after them.

const STATES = { open: 'open', closed: 'closed', 'in operation': 'open', 'not in operation': 'closed' };

// Minutes after midnight now in [zone].
function minutesNow(zone) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
  return h * 60 + m;
}
const minutes = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

export default async function read({ site, region, lang = 'en', zone = 'Europe/Vienna' }) {
  const now = minutesNow(zone);
  const url = `${site}/${lang}/live-info/table/lifts?regionId=${region}&loadMore=1&orderState=ASC`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'User-Agent': process.env.LIFTIE_USER_AGENT, 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const { html } = await res.json();
  if (typeof html !== 'string') throw new Error(`${url}: no table in the reply`);
  const text = s => s.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#039;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
  const cell = (row, name) => { const m = row.match(new RegExp(`headers="liveInfoTable-${name}"[^>]*>([\\s\\S]*?)</td>`)); return m ? text(m[1]) : ''; };
  const lifts = [];
  for (const row of html.split(/<tr[\s>]/).slice(1)) {
    const name = cell(row, 'name');
    const status = STATES[cell(row, 'state').toLowerCase()];
    if (!name || !status) continue;
    const hours = cell(row, 'uptime').match(/(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})/);
    // A lift given no hours is taken to keep a usual skiing day.
    const [opens, closes] = hours ? [minutes(hours[1]), minutes(hours[2])] : [8 * 60 + 30, 16 * 60 + 30];
    // A closing time before the opening time is after midnight (Bergbahn Lech-Oberlech, 07:00 to 01:00).
    const overnight = closes < opens;
    let state = status;
    if (status === 'open') {
      if (overnight ? (now >= closes && now < opens) : now >= closes) state = 'closed';
      else if (now < opens && !(overnight && now < closes)) state = 'scheduled';
    }
    lifts.push({ name, status: state, lift_type: cell(row, 'type') || null, opening_time: hours?.[1] ?? null, closing_time: hours?.[2] ?? null });
  }
  return lifts;
}
