// planneralm.at's "Betriebszeiten" page: an "anlage-list" of lifts, each an "anlage-item" with an icon
// (schlepplift, sessellift, kinderbahn, seillift), the name in <b> and a state, "offen" or "geschlossen".
// (Its pistes follow as "pisten-item"s, left alone.) No hours by lift, so an open one keeps a usual day.
//
// In sources.json: { "reader": "planneralm", "page": "https://www.planneralm.at/de/page/31/betriebszeiten" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = { schlepplift: 'surface_lift', seillift: 'surface_lift', sessellift: 'chair_lift', kinderbahn: 'magic_carpet' };

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<div class="anlage-item">([\s\S]*?<span>[^<]*<\/span>)/g)) {
    const icon = m[1].match(/icons\/icon-([a-z-]+)\.png/)?.[1];
    const name = text(m[1].match(/<b>([\s\S]*?)<\/b>/)?.[1] ?? '');
    const state = text(m[1].match(/<span>([^<]*)<\/span>/)[1]).toLowerCase();
    if (name && (state === 'offen' || state === 'geschlossen')) lifts.push(lift(name, state === 'offen' ? 'open' : 'closed', { type: TYPES[icon] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
