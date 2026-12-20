// arosalenzerheide.swiss's winter sports report: the "Lifts" panel lists each lift with an
// anlagen-status--open, --closed or --vorbereitung (in preparation) mark, its name in
// facilities__name and "Operating Hours: 08:20-16:20".
//
// In sources.json: { "reader": "arosa-lenzerheide", "page": "https://arosalenzerheide.swiss/en/Lenzerheide/Up-to-date/Winter-sports-report" }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const start = html.indexOf('id="collapse-lifts');
  if (start < 0) throw new Error('no lifts panel on the page');
  // The panel runs to the next accordion card (the slopes').
  const next = html.indexOf('accordion-card--facilities', start);
  const panel = html.slice(start, next < 0 ? undefined : next);
  const lifts = [];
  for (const row of panel.split(/anlagen-status anlagen-status--/).slice(1)) {
    const state = row.match(/^[a-z]+/)[0];
    const name = row.match(/facilities__name">([\s\S]*?)<\/span>/);
    if (!name || !text(name[1])) continue;
    const times = row.match(/facilities__opening-times">([\s\S]*?)<\/div>/);
    lifts.push(lift(text(name[1]), state === 'open' ? 'open' : 'closed', { hours: hours(times?.[1]), now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Zurich' }) {
  return parse(await get(page), minutesNow(zone));
}
