// TMR's lift table (Jasná and TMR's other resorts), which jasna.sk's "Lanovky a zjazdovky" page loads
// from laravel.jasna.sk/api/jasna/lanovky?lang=en as an HTML table: a row per lift, <td class="stav">
// with an <img alt="Open|Closed">, <td class="typ"> with the type in its title, the lift's code and
// <td class="name">. A sponsor's name after the lift's in brackets ("Grand - Brhliská (T5G SUPERJET)")
// is dropped. "Open" means running today. It gives no hours.
//
// Two lifts can share a name (the chairlift and the drag lift Koliesko - Luková), so each is kept with
// its type rather than made unique.
//
// In sources.json: { "reader": "tmr-data-cube", "api": "https://laravel.jasna.sk/api/jasna/lanovky?lang=en" }
import { get, lift, minutesNow, text } from '../lib/page.mjs';

const TYPES = [[/kabínk|gondola/i, 'gondola'], [/sedačk|chair/i, 'chair_lift'], [/vlek|drag|ski lift/i, 'surface_lift'], [/šikmý|twinliner|funicular/i, 'funicular']];

export function parse(html, now) {
  const lifts = [];
  for (const row of html.matchAll(/<tr id="item_\d+">([\s\S]*?)<\/tr>/g)) {
    const r = row[1];
    const state = r.match(/class="stav">\s*<img[^>]*alt="([^"]*)"/)?.[1] ?? '';
    const type = r.match(/class="typ">\s*<img[^>]*title="([^"]*)"/)?.[1] ?? '';
    const name = text(r.match(/class="name">([\s\S]*?)<\/td>/)?.[1] ?? '').replace(/\s*\([^)]*[A-Z]{3,}[^)]*\)$/, '');
    if (!name || !state) continue;
    lifts.push(lift(name, /^(open|otvoren)/i.test(state) ? 'open' : 'closed', { type: TYPES.find(([re]) => re.test(type))?.[1] ?? null, now }));
  }
  return lifts;
}

export default async function read({ api, zone = 'Europe/Bratislava' }) {
  return parse(await get(api), minutesNow(zone));
}
