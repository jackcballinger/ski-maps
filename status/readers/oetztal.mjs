// The Ötztal's resort sites (soelden.com, obergurgl.com): "Live information - status" with ?card=lifts
// carries its data as JSON in a data-data attribute: groups of items, a lift being
// { type: "lift", title: "10EUB Giggijoch", state: "open" | "closed", icon, text: "Operating time: 08:00 - 16:00<br>…" }.
// The title starts with the lift's kind (8EUB gondola, 6SK/4SB chair, SL drag lift), which the map leaves out.
//
// In sources.json: { "reader": "oetztal", "page": "https://www.soelden.com/en/live-information/status?card=lifts" }
import { get, hours, lift, minutesNow } from '../lib/page.mjs';

const ENTITIES = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'", '#039': "'" };
const attr = s => s.replace(/&(quot|amp|lt|gt|apos|#039);/g, (m, e) => ENTITIES[e]);
const TYPES = { lift: 'gondola', 'drag-lift': 'surface_lift', 'ski-conveyor-belt': 'magic_carpet' };

/** "10EUB Giggijoch" as "Giggijoch", "SL Karleskogl" as "Karleskogl". */
export const unkinded = name => name.replace(/^\d{0,2}(EUB|ZUB|KSB|DSB|SK|SB|PB|GB|SL)\s+/i, '');

function* items(o) {
  if (Array.isArray(o)) for (const v of o) yield* items(v);
  else if (o && typeof o === 'object') {
    if (o.type === 'lift' && o.title) yield o;
    else for (const v of Object.values(o)) yield* items(v);
  }
}

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/data-data="([^"]*)"/g)) {
    let data;
    try { data = JSON.parse(attr(m[1])); } catch { continue; }
    for (const l of items(data)) {
      const type = TYPES[l.icon] ?? (/^chairlift/.test(l.icon ?? '') ? 'chair_lift' : null);
      lifts.push(lift(unkinded(l.title.trim()), l.state === 'open' ? 'open' : 'closed', { hours: hours(l.text), type, now }));
    }
  }
  return lifts;
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
