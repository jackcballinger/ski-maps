// skijuwel.com's "Lifts and pistes" (Ski Juwel Alpbachtal Wildschönau): the first table on the page is
// the lifts' (the pistes', huts' and others' follow), a row per lift with table__status--open or
// --closed, the name in bold and its code after it ("Acherfeldlift" "W15"). It gives no hours.
//
// In sources.json: { "reader": "skijuwel", "page": "https://www.skijuwel.com/en/winter/lifts-and-pistes" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = { 'magic-carpet-lift': 'magic_carpet', 'tbar-lift': 'surface_lift', gondola: 'gondola', 'chairlift-4': 'chair_lift', 'chairlift-6': 'chair_lift', 'chairlift-2': 'chair_lift', 'chairlift-8': 'chair_lift' };

export function parse(html, now) {
  const start = html.indexOf('<table');
  if (start < 0) throw new Error('no lift table on the page');
  const table = html.slice(start, html.indexOf('</table>', start));
  const lifts = [];
  for (const m of table.matchAll(/<tr class="table__item">([\s\S]*?)<\/tr>/g)) {
    const state = m[1].match(/table__status--(\w+)/)?.[1];
    const name = text(m[1].match(/<span class="font-extra-bold">([\s\S]*?)<\/span>/)?.[1] ?? '');
    const icon = m[1].match(/class="icon icon-([a-z0-9-]+) fz24"/)?.[1];
    if (name) lifts.push(lift(name, state === 'open' ? 'open' : 'closed', { type: TYPES[icon] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
