// axamer-lizum.at's ski area page (/winter/skigebiet), rendered on the server: the "Lifte" section
// (id="lifte", up to id="pisten") lists each lift as a name and a state, "Geöffnet" or "Geschlossen",
// in spans of class "schrift-flach". No hours, so an open lift keeps a usual skiing day.
// Only the Axamer Lizum's own lifts: the Mutterer Alm's are another company's.
//
// In sources.json: { "reader": "axamer-lizum", "page": "https://www.axamer-lizum.at/winter/skigebiet" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const STATES = { 'geöffnet': 'open', geschlossen: 'closed', open: 'open', closed: 'closed' };

export function parse(html, now) {
  const from = html.indexOf('id="lifte"'), to = html.indexOf('id="pisten"', from);
  if (from < 0) throw new Error('no lift list on the page');
  const spans = [...html.slice(from, to < 0 ? undefined : to).matchAll(/<span class="schrift-flach inline-block">([^<]*)<\/span>/g)].map(m => text(m[1]));
  const lifts = [];
  for (let i = 0; i + 1 < spans.length; i++) {
    const state = STATES[spans[i + 1].toLowerCase()];
    if (state && !STATES[spans[i].toLowerCase()]) { lifts.push(lift(spans[i], state, { now })); i++; }
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
