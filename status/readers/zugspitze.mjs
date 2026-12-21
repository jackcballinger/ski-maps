// zugspitze.de's "Anlagen" page (Bayerische Zugspitzbahn): a section per ski area (id="facilities-zugspitze",
// "facilities-garmisch-classic", "facilities-wank"), each with a "Lifte & Bahnen" status group
// (id="<area>-lifts"): a row per lift with a dot (status-list__dot--open, --limited, --closed, --unknown),
// the name, the kind ("Pendelbahn", "Schlepplift") and today's hours ("08:30 – 16:30 Uhr").
//
// In sources.json: { "reader": "zugspitze", "page": "https://zugspitze.de/anlagen", "areas": ["zugspitze", "garmisch-classic"] }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

const STATES = { open: 'open', limited: 'open', closed: 'closed' };
const TYPES = [[/schlepp|seillift|tellerlift/i, 'surface_lift'], [/sessel/i, 'chair_lift'], [/förderband|teppich/i, 'magic_carpet'],
  [/zahnrad|standseil/i, 'funicular'], [/pendel/i, 'cable_car'], [/umlauf|gondel|kabine/i, 'gondola']];

export function parse(html, now, areas = ['zugspitze', 'garmisch-classic']) {
  const lifts = [];
  for (const area of areas) {
    const from = html.indexOf(`id="${area}-lifts"`);
    if (from < 0) continue;
    const to = html.indexOf('</ul>', from);
    for (const row of html.slice(from, to).split('<li class="status-list__row">').slice(1)) {
      const state = STATES[row.match(/status-list__dot--([a-z]+)/)?.[1]];
      const name = text(row.match(/<div class="status-list__name">([\s\S]*?)<\/div>/)?.[1] ?? '');
      const kind = text(row.match(/<div class="status-list__area">([\s\S]*?)<\/div>/)?.[1] ?? '');
      const time = text(row.match(/<div class="status-list__time">([\s\S]*?)<\/div>/)?.[1] ?? '');
      if (state && name) lifts.push(lift(name, state, { hours: hours(time), type: TYPES.find(([re]) => re.test(kind))?.[1] ?? null, now }));
    }
  }
  return unique(lifts);
}

export default async function read({ page, areas, zone = 'Europe/Berlin' }) {
  return parse(await get(page), minutesNow(zone), areas);
}
