// kitzsteinhorn.at's "Pistenplan & Öffnungszeiten": a live-status table per mountain (Kitzsteinhorn,
// Maiskogel, Lechnerberg), the lifts' with id="collapse-<mountain>-lift". Each row has a status-1 (open)
// or other status, the name, the kind (as a title) and the hours. Other tables (huts, pay desks) aren't read.
//
// In sources.json: { "reader": "kitzsteinhorn", "page": "https://www.kitzsteinhorn.at/de/winter/informationen/pistenplan-oeffnungszeiten" }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const table of html.split(/id="collapse-[a-z]+-lift"/).slice(1)) {
    const body = table.slice(0, table.search(/id="collapse-|<\/section>/) >>> 0);
    for (const row of body.split('class="live-status__table-row live-status__table-row--6" data-id=').slice(1)) {
      const cells = [...row.matchAll(/<div>([\s\S]*?)<\/div>/g)].map(m => m[1]);
      const state = row.match(/class="status status-(\d+)"/)?.[1];
      const name = text(cells[1] ?? '');
      if (!name || !state) continue;
      const type = row.match(/<span class="icon-\d+" title="([^"]*)"/)?.[1] ?? null;
      lifts.push(lift(name, state === '1' ? 'open' : 'closed', { hours: hours(text(cells[4] ?? '')), type, now }));
    }
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
