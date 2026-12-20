// engelberg.ch's "Open trails" (Engelberg-Titlis Tourism; the data is Sismedia's, shown by the site itself):
// a facilities-item per facility with an icon-status-check (open) or icon-status-error (closed), an HTML
// comment naming its kind ("<!-- gondelbahn -->") and its name. Lifts are told from pistes, trails and
// the like by that kind. It gives no hours. (titlis.ch itself sits behind a bot check, so isn't read.)
//
// In sources.json: { "reader": "engelberg", "page": "https://www.engelberg.ch/en/open-trails/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const KINDS = { gondelbahn: 'gondola', pendelbahn: 'cable_car', standseilbahn: 'funicular', skilift: 'surface_lift', foerderband: 'magic_carpet' };
const kind = k => KINDS[k] ?? (/^sesselbahn/.test(k) ? 'chair_lift' : undefined);

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/class="[^"]*\bfacilities-item"><div class="parts"><div class="parts-cell"><i class="icon-status-([a-z-]+)"><\/i><\/div><div class="parts-cell"><!-- ([a-z0-9_-]+) -->[\s\S]*?<div class="parts-cell"><p>([\s\S]*?)<\/p>/g)) {
    const type = kind(m[2]);
    const name = text(m[3]);
    if (type && name) lifts.push(lift(name, m[1] === 'check' ? 'open' : 'closed', { type, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Zurich' }) {
  return parse(await get(page), minutesNow(zone));
}
