// skipasslivigno.com's "Lifts and slopes": a row per lift (one-col-title-text-resorts-table__resort) with
// its number, an icon for its kind (icon-impianti gondola, icon-seggiovie chair, icon-skilift drag lift),
// its name ending in its kind ("Mottolino Gondola", "Federia chair lift") and a state, --opened or --closed.
// It gives no hours.
//
// In sources.json: { "reader": "livigno", "page": "https://www.skipasslivigno.com/en/lifts-and-slopes/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const KINDS = { 'icon-impianti': 'gondola', 'icon-seggiovie': 'chair_lift', 'icon-skilift': 'surface_lift' };

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/resort-icon (icon-[a-z-]+)"><\/i>\s*<div class="one-col-title-text-resorts-table__resort-name[^"]*">([\s\S]*?)<\/div>\s*<div class="one-col-title-text-resorts-table__resort-state [^"]*--([a-z]+)"/g)) {
    const type = KINDS[m[1]];
    // The map names the lift without its kind.
    const name = text(m[2]).replace(/\s+(gondola|chair ?lift|drag ?lift|ski ?lift|cable ?car)$/i, '');
    if (type && name) lifts.push(lift(name, m[3] === 'opened' ? 'open' : 'closed', { type, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone));
}
