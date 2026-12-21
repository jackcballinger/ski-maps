// obertauern.com's "Liftanlagen" page (Obertauern Daten): a table per section, the lifts' headed
// "Lifte" (then connections, rides down, night skiing and others, which aren't lifts of the map). A
// row's state is a picture: 1.gif running, 8.gif getting ready, 2.gif shut for now, 3.gif (or 0.gif)
// not running. The info box gives the day's hours ("Skibetrieb täglich von 9:00 Uhr - 16:00 Uhr").
//
// In sources.json: { "reader": "obertauern", "page": "https://www.obertauern.com/liftanlagen.html" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const STATES = { 1: 'open', 8: 'scheduled', 2: 'on_hold' };

export function parse(html, now) {
  const start = html.indexOf('section__title">Lifte</h2>');
  if (start < 0) throw new Error('no "Lifte" table on the page');
  const body = html.slice(start, html.indexOf('section__title"', start + 30) >>> 0);
  const day = html.match(/Skibetrieb täglich von (\d{1,2})[:.](\d{2}) Uhr\s*[-–]\s*(\d{1,2})[:.](\d{2})/);
  const h = day && [`${day[1].padStart(2, '0')}:${day[2]}`, `${day[3].padStart(2, '0')}:${day[4]}`];
  const lifts = [];
  for (const m of body.matchAll(/<tr class="od-obertauerndaten-row">([\s\S]*?)<\/tr>/g)) {
    const state = m[1].match(/Images\/(\w+)\.gif/)?.[1];
    const name = text(m[1].match(/class="liftname">([\s\S]*?)<\/td>/)?.[1] ?? '');
    const type = text(m[1].match(/class="liftdesc">([\s\S]*?)<\/td>/)?.[1] ?? '') || null;
    if (!name) continue;
    const status = STATES[state] ?? 'closed';
    // "Getting ready" and "shut for now" are what they say whatever the time.
    lifts.push(status === 'open' ? lift(name, 'open', { hours: h, type, now }) : { ...lift(name, 'closed', { hours: h, type, now }), status });
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
