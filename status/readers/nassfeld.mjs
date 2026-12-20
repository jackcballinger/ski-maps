// nassfeld.at's "Anlagen" page (Pimcore): two tabs, "open" and "all", each with a table of facilities. A
// lift's row has an icon (table-facilities__lift-icon: cabin, cable-car, draglift, conveyor), its number,
// its name, its height and a "status status-open" or "status status-closed" dot. The page gives no hours
// by lift (its "Betriebszeiten" are free text by date), so a lift open today keeps a usual skiing day.
//
// In sources.json: { "reader": "nassfeld", "page": "https://www.nassfeld.at/de/Winter-World/Sun-Ski-World/Skigebiet-Nassfeld/Anlagen" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = { cabin: 'gondola', 'cable-car': 'chair_lift', draglift: 'surface_lift', conveyor: 'magic_carpet' };

export function parse(html, now) {
  // The "all" tab, if there is one: the "open" tab repeats some of it.
  const all = html.indexOf('id="allLift"');
  const body = all >= 0 ? html.slice(all) : html;
  const lifts = [];
  for (const row of body.split(/<tr[\s>]/).slice(1)) {
    const icon = row.match(/icon icon-([a-z-]*) table-facilities__lift-icon/);
    const state = row.match(/status status-(open|closed)/);
    if (!icon || !state) continue;
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => text(m[1]));
    const name = cells[2];
    if (name) lifts.push(lift(name, state[1], { type: TYPES[icon[1]] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
