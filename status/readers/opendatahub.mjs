// Open Data Hub (opendatahub.com, South Tyrol; CC0): Dolomiti Superski's lifts, each with IsOpen and where
// its valley station is. One request gives all of them (some 440); a resort's are the ones whose valley
// station lies in its box, padded by about a kilometre. Lifts come with German, Italian and English names:
// each is listed under all of them, so the app's name matching can take whichever its map uses. No hours.
//
// In sources.json: { "reader": "opendatahub", "bbox": [west, south, east, north] }
import { get, lift, minutesNow } from '../lib/page.mjs';

const URL = 'https://tourism.api.opendatahub.com/v1/ODHActivityPoi?source=dss&active=true&pagesize=5000&tagfilter=lifts'
  + '&fields=Id,Detail.de.Title,Detail.it.Title,Detail.en.Title,IsOpen,GpsPoints.valleystationpoint,GpsPoints.position';
const PAD = 0.01;

export function parse(doc, [west, south, east, north], now) {
  const items = doc?.Items;
  if (!Array.isArray(items)) throw new Error('unexpected Open Data Hub answer');
  const padLon = PAD / Math.cos(((south + north) / 2) * Math.PI / 180);
  const lifts = [], seen = new Set();
  for (const it of items) {
    const at = it['GpsPoints.valleystationpoint'] ?? it['GpsPoints.position'];
    if (typeof it.IsOpen !== 'boolean' || at?.Latitude == null || at?.Longitude == null) continue;
    if (at.Longitude < west - padLon || at.Longitude > east + padLon || at.Latitude < south - PAD || at.Latitude > north + PAD) continue;
    for (const t of [it['Detail.de.Title'], it['Detail.it.Title'], it['Detail.en.Title']]) {
      const name = String(t ?? '').trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      lifts.push(lift(name, it.IsOpen ? 'open' : 'closed', { now }));
    }
  }
  return lifts;
}

export default async function read({ bbox, zone = 'Europe/Rome' }) {
  return parse(await get(URL, { json: true }), bbox, minutesNow(zone));
}
