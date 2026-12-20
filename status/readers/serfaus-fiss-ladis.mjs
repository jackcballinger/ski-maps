// serfaus-fiss-ladis.at's ski area status page: a table per tab, the lifts' under id="nav-lift", each
// row status ("Open"/"Closed"), name, type and hours ("8.45am - 4.00pm").
//
// In sources.json: { "reader": "serfaus-fiss-ladis", "page": "https://www.serfaus-fiss-ladis.at/en/live-info/skigebietsstatus" }
import { get, hours, lift, minutesNow, text } from '../lib/page.mjs';

export function parse(html, now) {
  const start = html.indexOf('id="nav-lift"');
  if (start < 0) throw new Error('no lifts tab on the page');
  const end = html.indexOf('class="tab-pane', start);
  const pane = html.slice(start, end < 0 ? undefined : end);
  const body = pane.slice(pane.indexOf('<tbody'), pane.indexOf('</tbody>'));
  const lifts = [];
  for (const row of body.split(/<tr[\s>]/).slice(1)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => text(m[1]));
    const [state, name, type, time] = cells;
    if (!name) continue;
    lifts.push(lift(name, /^open/i.test(state) ? 'open' : 'closed', { hours: hours(time), type, now }));
  }
  return lifts;
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
