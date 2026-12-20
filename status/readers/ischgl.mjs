// ischgl.com's "Open facilities" page for the Silvretta Arena Ischgl-Samnaun: each lift is an accordion
// item whose header has a status icon (facilities-accordion-item__status-icon--open or --closed), the
// lift's code ("A1") and its name in <h5 class="mb-0">; its body gives "Operating hours 08:30 - 16:00".
// Slopes on the same page have their names in a differently classed <h5>, so aren't taken.
//
// In sources.json: { "reader": "ischgl", "page": "https://www.ischgl.com/en/winter/silvretta-arena/open-facilities" }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const parts = html.split('<h5 class="mb-0">');
  const lifts = [];
  for (let i = 1; i < parts.length; i++) {
    const name = text(parts[i].slice(0, parts[i].indexOf('</h5>')));
    // The header before the name: its last status icon is the lift's.
    const states = [...parts[i - 1].matchAll(/facilities-accordion-item__status-icon--([a-z]+)/g)];
    if (!name || !states.length) continue;
    const time = text(parts[i]).match(/Operating hours (\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})/);
    lifts.push(lift(name, states.at(-1)[1] === 'open' ? 'open' : 'closed', { hours: hours(time?.[1]), now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
