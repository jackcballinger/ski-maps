// planai.at's mountain report, one page per mountain of Schladming-Dachstein's "4-Berge-Skischaukel"
// (Planai, Hochwurzen, Hauser Kaibling, Reiteralm): the lifts table is the one headed "status and
// name", each row's state in table-area__indicator--open, --closed or --maintenance. No hours.
//
// In sources.json: { "reader": "planai", "pages": ["https://www.planai.at/en/info-service/mountain-report/planai_resort_6324", …] }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const table of html.split(/<table[\s>]/).slice(1)) {
    const head = table.match(/<thead[\s\S]*?<\/thead>/)?.[0] ?? '';
    if (!/^status and name\b/i.test(text(head))) continue;
    for (const m of table.matchAll(/table-area__indicator--([a-z-]+)[^>]*><\/span>([^<]*)</g)) {
      const name = text(m[2]);
      if (name) lifts.push(lift(name, m[1] === 'open' ? 'open' : 'closed', { now }));
    }
  }
  return lifts;
}

export default async function read({ pages, zone = 'Europe/Vienna' }) {
  const now = minutesNow(zone);
  const lifts = [];
  for (const page of pages) lifts.push(...parse(await get(page), now));
  return unique(lifts);
}
