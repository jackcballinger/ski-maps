// silvretta-montafon.at's lift info page: a table per village (Schruns, St. Gallenkirch, Gaschurn)
// headed "Facility | Status", each row the name in bold and a state-with-icon is-open or is-closed.
// The ski runs, restaurants and the rest follow in tables with other headings. No hours.
//
// In sources.json: { "reader": "silvretta-montafon", "page": "https://www.silvretta-montafon.at/en/info-service/lift-info" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const table of html.split(/<table[\s>]/).slice(1)) {
    const head = table.match(/<thead[\s\S]*?<\/thead>/)?.[0] ?? '';
    if (!/^Facility\b/.test(text(head))) continue;
    for (const row of table.split(/<tr[\s>]/).slice(1)) {
      const name = row.match(/<td class="strong[^"]*"[^>]*>([\s\S]*?)<\/td>/);
      const state = row.match(/state-with-icon is-([a-z]+)/);
      if (name && state && text(name[1])) lifts.push(lift(text(name[1]), state[1] === 'open' ? 'open' : 'closed', { now }));
    }
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
