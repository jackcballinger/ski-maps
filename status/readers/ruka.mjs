// Ruka: ruka.fi's slopes and lifts page asks /en/api/slopes_and_lifts?routes=…&lifts=…&season=winter
// for its lifts, each with today's hours ("open_today": "9:30-19:00") or none when it isn't running today:
//   { "lifts": [{ "name": "Village Express (A)", "type": "6person chair", "open_today": "9:30-19:00", … }] }
// The letter in brackets is the lift's mark on the piste map, which the map doesn't use. The Ruka Coaster
// (a summer-style coaster run in winter too) isn't a lift for skiing, so it's left out.
//
// In sources.json: { "reader": "ruka", "api": "https://www.ruka.fi/en/api/slopes_and_lifts?routes=&lifts=1,…,23&season=winter" }
import { get, hours, lift, minutesNow } from '../lib/page.mjs';

export function parse(data, now) {
  if (!Array.isArray(data?.lifts)) throw new Error('no lifts in the reply');
  return data.lifts.filter(l => l.name && !/coaster/i.test(l.name)).map(l => {
    const h = hours(l.open_today);
    return lift(l.name.replace(/\s*\([A-Z]\)\s*$/, '').trim(), h ? 'open' : 'closed', { hours: h, type: l.type || null, now });
  });
}

export default async function read({ api, zone = 'Europe/Helsinki' }) {
  return parse(await get(api, { json: true }), minutesNow(zone));
}
