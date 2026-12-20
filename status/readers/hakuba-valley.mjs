// Hakuba Valley's ten resorts: hakubavalley.com/en/weather_en/ lists every lift of each, as it stands now,
// under the resort's name:
//   <h3>Hakuba Happo-One Snow Resort</h3> … <tr class="status_open"><td>Alpen Quad</td><td>OPEN</td></tr>
// OPEN, STAND BY (not yet running today), CLOSED, and now and then a hold for wind (SUSPENDED / ON HOLD).
// The page is the resorts' live board, so OPEN is running now; it's still held to a usual day's hours.
// A lift's evening or early-morning sessions get rows of their own ("Toomi Sky Four Lift（Night Ski）"):
// the same lift, so they're left out and the lift's daytime row stands.
//
// In sources.json: { "reader": "hakuba-valley", "page": "https://www.hakubavalley.com/en/weather_en/",
//   "resorts": ["Hakuba Happo-One Snow Resort", …] }: only those resorts' lifts (the area may map some of them).
import { get, lift, minutesNow, text } from '../lib/page.mjs';

const STATUS = [[/^open/i, 'open'], [/^stand ?by|^before/i, 'scheduled'], [/suspend|hold|wind|stop/i, 'on_hold']];

export function parse(html, now, { resorts = null } = {}) {
  const lifts = [];
  for (const block of html.split(/<div class="lift-item\b/).slice(1)) {
    const resort = text(block.match(/<h3>([\s\S]*?)<\/h3>/)?.[1] ?? '');
    if (resorts && !resorts.includes(resort)) continue;
    for (const [, name, state] of block.matchAll(/<tr class="status_[a-z]+"><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td>/g)) {
      const n = text(name);
      if (!n || /[（(](night|sunrise)[^）)]*[）)]/i.test(n)) continue;
      const s = STATUS.find(([re]) => re.test(text(state)))?.[1] ?? 'closed';
      lifts.push(lift(n, s, { now }));
    }
  }
  return lifts;
}

export default async function read({ page, resorts, zone = 'Asia/Tokyo' }) {
  return parse(await get(page), minutesNow(zone), { resorts });
}
