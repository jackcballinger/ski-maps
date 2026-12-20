// matterhornparadise.ch, Zermatt Bergbahnen's site: "Lifts and pistes" has a tab per area (Matterhorn
// Glacier Paradise, Sunnegga-Rothorn, Gornergrat…), each fetched as JSON from /en/facility-tab?tab=<id>
// with its HTML inside. A lift is an accordion item (id="accordion-liftsHeading…") with its name, a
// facilities-collapse-item__dot is-open or is-closed, and its hours ("08:30 - 16:20").
//
// In sources.json: { "reader": "zermatt", "site": "https://www.matterhornparadise.ch", "tabs": [3000412, …] }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const item of html.split(/id="accordion-liftsHeading/).slice(1)) {
    const name = item.match(/facilities-collapse-item__name">([\s\S]*?)<\/span>/);
    const state = item.match(/facilities-collapse-item__dot[^"]*\bis-([a-z]+)/);
    if (!name || !state || !text(name[1])) continue;
    const times = item.match(/<span>(\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})<\/span>/);
    lifts.push(lift(text(name[1]), state[1] === 'open' ? 'open' : 'closed', { hours: hours(times?.[1]), now }));
  }
  return lifts;
}

export default async function read({ site, tabs, lang = 'en', zone = 'Europe/Zurich' }) {
  const now = minutesNow(zone);
  const lifts = [];
  for (const tab of tabs) {
    const { html } = await get(`${site}/${lang}/facility-tab?tab=${tab}&date=`, { json: true, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    if (typeof html !== 'string') throw new Error(`tab ${tab}: no HTML in the reply`);
    lifts.push(...parse(html, now));
  }
  return unique(lifts);
}
