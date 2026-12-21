// kaunertaler-gletscher.at's "Opening hours" page: a table (ktgTable, under id="liftStatus") with a row
// per lift, its name, its hours ("09:00 - 16:00") and a dot: "tableDot" green, running today, or
// "tableDot closed", not.
//
// In sources.json: { "reader": "kaunertal", "page": "https://www.kaunertaler-gletscher.at/en/kaunertal-glacier/service-und-informations/opening-hours.html" }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = { schlepplift: 'surface_lift', sessellift: 'chair_lift', gondel: 'gondola' };

export function parse(html, now) {
  const start = html.indexOf('id="liftStatus"');
  if (start < 0) throw new Error('no lift table on the page');
  const table = html.slice(start, html.indexOf('</table>', start));
  const lifts = [];
  for (const m of table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const name = text(m[1].match(/<td scope="row" class="hideOnMobile">([\s\S]*?)<\/td>/)?.[1] ?? '');
    if (!name) continue;
    const dot = m[1].match(/<td class="status[^"]*">\s*<div class="tableDot([^"]*)"/)?.[1] ?? '';
    const type = TYPES[m[1].match(/<td class="type[^"]*">\s*<i class="icon icon-([a-z]+)"/)?.[1]] ?? null;
    const h = hours(text(m[1].match(/<td class="workingPeriod">([\s\S]*?)<\/td>/)?.[1] ?? ''));
    lifts.push(lift(name, /\bclosed\b/.test(dot) ? 'closed' : 'open', { hours: h, type, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
