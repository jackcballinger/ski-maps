// Nozawa Onsen's "slopes and lifts" page (en.nozawaski.com/the-mountain/moutain-info/slopes-lifts/):
// the lift status is drawn over the piste map, a div.layer_lift per lift with the lift's name as the
// alt of its picture and the state in the picture's file name, …_on.gif in service or …_off.gif closed
// (lifts not running this season are commented out of the page, so they're skipped). No hours by lift,
// so an open one keeps a usual day.
//
// In sources.json: { "reader": "nozawa", "page": "<slopes and lifts address>", "zone": "Asia/Tokyo" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = [[/gondola/i, 'gondola'], [/double|triple|quad|chair/i, 'chair_lift']];

export function parse(html, now) {
  const lifts = [];
  const page = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of page.matchAll(/<div class="layer_lift"[^>]*>[\s\S]*?alt="([^"]*)" data-src="[^"]*_(on|off)\.gif"/g)) {
    const name = text(m[1]).replace(/\s*\[\d+\]$/, '');
    if (name) lifts.push(lift(name, m[2] === 'on' ? 'open' : 'closed', { type: TYPES.find(([re]) => re.test(name))?.[1] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Asia/Tokyo' }) {
  return parse(await get(page), minutesNow(zone));
}
