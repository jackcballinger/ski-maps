// jungfrau.ch's slope report gets its data from /api/live-data/resort?locale=en on the same site: JSON with
// a list of resorts (Grindelwald-Wengen, Grindelwald-First, Mürren-Schilthorn), each with its lifts
// { name, liftType, status: "OPEN" | "CLOSED" | "UNAVAILABLE", info }. The info text, where there is one,
// gives the hours ("Betriebszeiten 09:00 - 16:00"). Buses and the avalanche danger, listed with the lifts,
// are left out.
//
// In sources.json: { "reader": "jungfrau", "api": "https://www.jungfrau.ch/api/live-data/resort?locale=en" }
import { get, hours, lift, minutesNow, unique } from '../lib/page.mjs';

const NOT_LIFTS = new Set(['BUS', 'SKI_BUS', 'AVALANCHE_INFO']);
const TYPES = { RACK_RAILWAY: 'railway', FUNICULAR: 'funicular', AERIAL_TRAMWAY: 'cable_car', CABLE_CAR: 'gondola',
  SKI_LIFT: 'surface_lift', CONVEYOR_BELT: 'magic_carpet' };

export function parse(data, now) {
  if (!Array.isArray(data?.resorts)) throw new Error('no resorts in the reply');
  const lifts = [];
  for (const r of data.resorts) for (const l of r.lifts ?? []) {
    if (!l.name || NOT_LIFTS.has(l.liftType)) continue;
    const type = TYPES[l.liftType] ?? (/^CHAIR_LIFT/.test(l.liftType) ? 'chair_lift' : null);
    lifts.push(lift(l.name.trim(), l.status === 'OPEN' ? 'open' : 'closed', { hours: hours(l.info), type, now }));
  }
  return unique(lifts);
}

export default async function read({ api, zone = 'Europe/Zurich' }) {
  return parse(await get(api, { json: true }), minutesNow(zone));
}
