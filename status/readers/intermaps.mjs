// Intermaps (intermaps.com), the interactive piste maps many Alpine resorts embed: its map data for a resort,
// https://<host>.intermaps.com/<map>/data?lang=en, lists every lift with its live state ("open", "closed",
// "in_preparation", "unknown"). Titles can lead with the lift's number ("106 Korer"), which is dropped. The
// data gives no hours, so lib's lift() takes a usual skiing day for "open" before and after it.
//
// In sources.json: { "reader": "intermaps", "map": "kronplatz", "host": "winter" }   (host defaults to winter;
// the Zillertal resorts are on "zillertal")
import { get, lift, minutesNow, unique } from '../lib/page.mjs';

const STATES = { open: 'open', closed: 'closed', in_preparation: 'scheduled' };
const TYPES = [[/gondola|cabin|funitel/i, 'gondola'], [/cable car|aerial|tram/i, 'cable_car'], [/chair/i, 'chair_lift'],
  [/ski lift|t-bar|drag|tow|button|platter/i, 'surface_lift'], [/carpet|conveyor/i, 'magic_carpet'], [/funicular|railway|train/i, 'funicular']];

export function parse(data, now) {
  const lifts = [];
  for (const l of data?.lifts ?? []) {
    const p = l.popup ?? {};
    const status = STATES[p.status ?? l.status];
    const name = String(p.title ?? '').replace(/^\d+[a-z]?\s+(?=\D)/i, '').trim();
    if (!status || !name) continue;
    const kind = String(p.subtitle ?? l.subtitle ?? '');
    const type = TYPES.find(([re]) => re.test(kind))?.[1] ?? null;
    lifts.push(lift(name, status, { type, now }));
  }
  return unique(lifts);
}

export default async function read({ map, host = 'winter', lang = 'en', zone = 'Europe/Vienna' }) {
  const data = await get(`https://${host}.intermaps.com/${map}/data?lang=${lang}`, { json: true });
  return parse(data, minutesNow(zone));
}
