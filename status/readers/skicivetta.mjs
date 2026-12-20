// Ski Civetta: skicivetta.com/it/live/impianti-e-piste, the consortium's own page (Dolomiti Superski's turns
// automated requests away), has a table of lifts and one of slopes for each side of the area:
//   <caption …>Impianti – Val di Zoldo</caption> … <tr><th scope="row">Delle Coste<span class="nota"> · maltempo</span></th>
//     <td>Seggiovia 4</td><td>08:30–16:15</td><td><span class="badge chiuso">Chiuso</span></td></tr>
// "aperto" is running today; anything else (chiuso, and a note such as "maltempo", bad weather) isn't.
//
// In sources.json: { "reader": "skicivetta", "page": "https://skicivetta.com/it/live/impianti-e-piste" }
import { get, hours, lift, minutesNow, text } from '../lib/page.mjs';

const TYPES = [[/cabinovia/i, 'gondola'], [/funivia/i, 'cable_car'], [/seggiovia/i, 'chair_lift'], [/sciovia|skilift/i, 'surface_lift'], [/tappeto/i, 'magic_carpet']];

export function parse(html, now) {
  const lifts = [];
  for (const table of html.split(/<table\b/).slice(1)) {
    if (!/<caption[^>]*>\s*Impianti\b/i.test(table)) continue;   // the slopes' tables say "Piste"
    for (const row of table.split(/<tr\b/).slice(2)) {
      const name = text((row.match(/<th scope="row"[^>]*>([\s\S]*?)<\/th>/)?.[1] ?? '').replace(/<span class="nota"[\s\S]*?<\/span>/g, ''));
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => m[1]);
      const state = cells[2]?.match(/class="badge ([a-z]+)"/)?.[1];
      if (!name || !state) continue;
      const type = text(cells[0] ?? '');
      lifts.push(lift(name, state === 'aperto' ? 'open' : 'closed', {
        hours: hours(text(cells[1] ?? '')), type: TYPES.find(([re]) => re.test(type))?.[1] ?? (type || null), now,
      }));
    }
  }
  return lifts;
}

export default async function read({ page, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone));
}
