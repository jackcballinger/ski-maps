// skipasslivigno.com's "Lifts and slopes": a row per lift (one-col-title-text-resorts-table__resort) with
// its number, an icon for its kind (icon-impianti gondola, icon-seggiovie chair, icon-skilift drag lift),
// its name ending in its kind ("Mottolino Gondola", "Federia chair lift") and a state, --opened or --closed.
// It gives no hours. The name keeps the lift's number, as "Federia (14)": the resort's piste map numbers
// its lifts, and the map (OpenStreetMap) names Livigno's the same way; it also tells apart the chair and
// the drag lift both called San Rocco (17a, 17b).
//
// In sources.json: { "reader": "livigno", "page": "https://www.skipasslivigno.com/en/lifts-and-slopes/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const KINDS = { 'icon-impianti': 'gondola', 'icon-seggiovie': 'chair_lift', 'icon-skilift': 'surface_lift' };

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/resort-number[^"]*">\s*N\.(?:&nbsp;|\s)*([0-9]+[a-z]?)\s*<\/div>\s*<i class="[^"]*resort-icon (icon-[a-z-]+)"><\/i>\s*<div class="one-col-title-text-resorts-table__resort-name[^"]*">([\s\S]*?)<\/div>\s*<div class="one-col-title-text-resorts-table__resort-state [^"]*--([a-z]+)"/g)) {
    const type = KINDS[m[2]];
    // The map names the lift without its kind.
    const name = text(m[3]).replace(/\s+(gondola|chair ?lift|drag ?lift|ski ?lift|cable ?car)$/i, '');
    if (type && name) lifts.push(lift(`${name} (${m[1]})`, m[4] === 'opened' ? 'open' : 'closed', { type, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone));
}
