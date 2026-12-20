// snow-space.com's lift and piste status (/openlifts), Snow Space Salzburg with its neighbours in the
// Salzburger Sportwelt: a tab per village, each with a "Lifts" table (and a "Pistes" one after it),
// a row's state in lift-status--open, --closed or --in_preparation. It gives no hours.
//
// In sources.json: { "reader": "snow-space", "page": "https://www.snow-space.com/openlifts" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  // Each section begins with its heading; only those headed "Lifts" are lifts.
  for (const section of html.split(/<h2[^>]*>/).slice(1)) {
    if (text(section.slice(0, section.indexOf('<'))) !== 'Lifts') continue;
    for (const m of section.matchAll(/lift-status--([a-z_]+)"[\s\S]*?<div class="col-5">([\s\S]*?)<\/div>/g)) {
      // Some names start with the lift's number ("21 Grafenbergbahn 1"), which the map leaves out.
      const name = text(m[2]).replace(/^\d{1,3}\s+(?=\S)/, '');
      if (name && name !== 'lift name') lifts.push(lift(name, m[1] === 'open' ? 'open' : 'closed', { now }));
    }
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
