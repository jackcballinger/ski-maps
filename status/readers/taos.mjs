// Taos Ski Valley: skitaos.com/lifts carries its lift and trail status in the page's own data, one
// object per lift, trail and venue. Lifts are the ones with a wait time ("waitMinutes"):
//   {"_id":"…","resort":"…","slug":"lift-7a","name":"Lift 7A","status":"open","statusText":"Open", …,
//    "hours":{"mo":{"open":"9:00am","close":"4:00pm"}, …},"mountainArea":null, …,"waitMinutes":0}
// The data sits inside a script as an escaped string, so quotes come as \".
//
// In sources.json: { "reader": "taos", "page": "https://www.skitaos.com/lifts" }
import { get, hours, lift, minutesNow, unique } from '../lib/page.mjs';

const DAYS = ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'];
const STATES = { open: 'open', closed: 'closed', hold: 'on_hold', on_hold: 'on_hold', scheduled: 'scheduled', expected: 'scheduled' };

export function parse(html, now, day) {
  const s = html.replace(/\\"/g, '"');
  const lifts = [];
  // Each object from its "_id" to the next one's; a lift's has a name, a status and a wait time.
  const starts = [...s.matchAll(/\{"_id":"[0-9a-f]+"/g)].map(m => m.index);
  for (let i = 0; i < starts.length; i++) {
    const o = s.slice(starts[i], starts[i + 1] ?? starts[i] + 4000);
    if (!o.includes('"waitMinutes":')) continue;
    const name = o.match(/"name":"([^"]+)"/)?.[1];
    const status = o.match(/"status":"([a-z_]+)"/)?.[1];
    // Venues (restaurants, scenic rides, activities) share the shape but are named with an emoji first.
    if (!name || !status || !/^[A-Za-z0-9]/.test(name.trim())) continue;
    const today = o.match(new RegExp(`"${day}":\\{([^}]*)\\}`))?.[1] ?? '';
    const at = k => today.match(new RegExp(`"${k}":"([^"]*)"`))?.[1] ?? '';
    lifts.push(lift(name.trim(), STATES[status] ?? 'closed', { hours: hours(`${at('open')} - ${at('close')}`), now }));
  }
  if (!lifts.length) throw new Error('no lifts in the page');
  return unique(lifts);
}

export default async function read({ page, zone = 'America/Denver' }) {
  const day = DAYS[new Date(new Date().toLocaleString('en-US', { timeZone: zone })).getDay()];
  return parse(await get(page), minutesNow(zone), day);
}
