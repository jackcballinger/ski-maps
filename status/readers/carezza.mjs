// Carezza's "Lifts & slopes" page (carezza.it/en/lift-systems/ski-area/lifts-slopes): a table row per
// lift, <i class="open|half|close"> for its state, the name in <strong> above its type, an
// <img src="/build/img/lifts/…"> (slopes' rows have none) and its hours ("08:30-16:30"). "open" means
// running today; "half" (part of it running) is taken as open.
//
// In sources.json: { "reader": "carezza", "page": "https://carezza.it/en/lift-systems/ski-area/lifts-slopes" }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = { cablecar: 'gondola', cableway: 'cable_car', chairlift: 'chair_lift', skilift: 'surface_lift', 'moving carpet': 'magic_carpet' };

export function parse(html, now) {
  const lifts = [];
  for (const row of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const r = row[1];
    if (!r.includes('/img/lifts/')) continue;
    const m = r.match(/<i class="(open|half|close)"[\s\S]*?<strong>([\s\S]*?)<\/strong>(?:<br\s*\/?>([^<]*))?[\s\S]*?<img[^>]*\/img\/lifts\/[\s\S]*?<\/td>\s*<td>([\s\S]*?)<\/td>/);
    if (!m) continue;
    const name = text(m[2]);
    const type = text(m[3] ?? '');
    if (name) lifts.push(lift(name, m[1] === 'close' ? 'closed' : 'open', { hours: hours(text(m[4])), type: TYPES[type.toLowerCase()] ?? (type || null), now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone));
}
