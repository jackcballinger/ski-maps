// Resorts of Canada (RCR) sites (skifernie.com): the snow report page fills its lift boxes from
// /wp-json/rcr/v1/lift-status, which answers with the day's hours and a small table per lift:
//   { "open": "9:30 am", "close": "4:30 pm",
//     "lifts": { "TimberBowl": "<table class='bowlTblStatus'><tr><td><div class='btn-rcr btn-rcr-red'>Closed</div></td>
//                               <td style='padding-left:5px;'>TIMBER BOWL EXPRESS QUAD</td></tr></table>", … } }
// Names come in capitals; they're given back in title case, as the map names them.
//
// In sources.json: { "reader": "rcr", "api": "https://skifernie.com/wp-json/rcr/v1/lift-status", "zone": "America/Edmonton" }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

const SMALL = new Set(['of', 'the', 'and']);
const titled = s => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, p, c) => p + c.toUpperCase())
  .replace(/\b(Of|The|And)\b/g, (w, x, i) => (i && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w))
  .replace(/\bT-bar\b/g, 'T-Bar');

function state(word) {
  if (/^open/i.test(word)) return 'open';
  if (/hold|standby|delay|wind/i.test(word)) return 'on_hold';
  if (/schedul|expected|anticipat/i.test(word)) return 'scheduled';
  return 'closed';
}

export function parse(data, now) {
  if (!data?.lifts || typeof data.lifts !== 'object') throw new Error('no lifts in the reply');
  const h = hours(`${data.open ?? ''} - ${data.close ?? ''}`);
  return unique(Object.values(data.lifts).map(html => {
    const cells = [...String(html).matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => text(m[1]));
    if (cells.length < 2 || !cells[1]) return null;
    return lift(titled(cells[1]), state(cells[0]), { hours: h, now });
  }).filter(Boolean));
}

export default async function read({ api, zone = 'America/Edmonton' }) {
  return parse(await get(api, { json: true }), minutesNow(zone));
}
