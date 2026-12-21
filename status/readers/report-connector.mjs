// The "report connector" status report some Swiss resort sites render (aletscharena.ch's
// /en/here-now/live/status-report/status-report-winter): a div.report-connector__tile per lift, piste or
// place, with data-element-type="lifts" for lifts, the kind of lift as the title of its icon
// ("Gondelbahn", "Sesselbahn 4er", "Skilift"…), the name in data-title (the lift's letter, "A1", is in
// data-label and left out, as on the piste map) and the state as report-connector__tile-status-text--<n>:
// 2 open, 1 closed, 0 out of service. No hours by lift, so an open one keeps a usual day.
//
// In sources.json: { "reader": "report-connector", "page": "<status report address>" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = [[/^pendelbahn|^luftseilbahn/i, 'cable_car'], [/^gondel/i, 'gondola'], [/^sessel/i, 'chair_lift'],
  [/^skilift|^schlepp|^kinderlift|^bügel/i, 'surface_lift'], [/^förderband|^zauberteppich/i, 'magic_carpet'], [/^standseilbahn/i, 'funicular']];
const STATES = { 2: 'open', 1: 'closed', 0: 'closed' };

export function parse(html, now) {
  const lifts = [];
  for (const tile of html.split(/<div class="report-connector__tile" /).slice(1)) {
    if (!/^[^>]*data-element-type="lifts"/.test(tile)) continue;
    const name = text(tile.match(/data-title="([^"]*)"/)?.[1] ?? '').replace(/&amp;/g, '&');
    const state = STATES[tile.match(/report-connector__tile-status-text--(\d)"/)?.[1]];
    const kind = tile.match(/report-connector__tile-title-icon" title="([^"]*)"/)?.[1] ?? '';
    if (!name || !state) continue;
    lifts.push(lift(name, state, { type: TYPES.find(([re]) => re.test(kind))?.[1] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Zurich' }) {
  return parse(await get(page), minutesNow(zone));
}
