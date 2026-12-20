// Writes conditions/areas.json: for each Pisteur area, its top and bottom lift stations (for the forecast) and the
// EAWS avalanche warning regions its lift stations lie in. Run it again when areas are added to the app:
//
//     node conditions/map-areas.mjs <ski-app checkout> [eaws-regions cache dir]
//
// The region outlines are the EAWS micro-regions (gitlab.com/eaws/eaws-regions, CC0), fetched once into the cache.
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { current, regionsOf } from './lib/regions.mjs';

const [appDir, cacheArg] = process.argv.slice(2);
if (!appDir) { console.error('usage: map-areas.mjs <ski-app checkout> [cache dir]'); process.exit(2); }
const cache = resolve(cacheArg ?? join(tmpdir(), 'eaws-regions'));
const here = import.meta.dirname;
// Every EAWS service whose regions touch the Alps and Pyrenees areas Pisteur has, read by us or not, so an area on
// a border knows which part of it has no level. North America isn't in EAWS: those areas get no regions.
const PROVIDERS = ['AD', 'AT-02', 'AT-05', 'AT-06', 'AT-07', 'AT-08', 'CH', 'DE-BY', 'FR', 'IT-21', 'IT-23', 'IT-25', 'IT-32-BZ', 'IT-32-TN', 'IT-34', 'ES-CT-L', 'ES-CT', 'SI'];
const RAW = p => `https://gitlab.com/eaws/eaws-regions/-/raw/master/public/micro-regions/${p}_micro-regions.geojson.json`;

await mkdir(cache, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const features = [];
for (const p of PROVIDERS) {
  const file = join(cache, `${p}.json`);
  try { await access(file); } catch {
    const r = await fetch(RAW(p), { headers: { 'User-Agent': 'Pisteur conditions (github.com/jackcballinger/ski-maps)' } });
    if (!r.ok) { console.warn(`${p}: ${r.status}`); continue; }
    await writeFile(file, await r.text());
  }
  features.push(...current(JSON.parse(await readFile(file, 'utf8')).features, today));
}

const areas = JSON.parse(await readFile(join(appDir, 'tools', 'areas.json'), 'utf8'));
async function graphOf(id) {
  for (const p of [join(appDir, 'areas', id, 'graph.json'), join(appDir, 'app', 'src', 'main', 'assets', 'areas', id, 'graph.json')]) {
    try { return JSON.parse(await readFile(p, 'utf8')); } catch {}
  }
  return null;
}

const out = { _about: 'Made by conditions/map-areas.mjs from the app\'s areas: each area\'s highest and lowest lift station, and the EAWS micro-regions (CC0) its lift stations are in. outside: lift stations in no EAWS region.' };
for (const [id, a] of Object.entries(areas)) {
  const g = await graphOf(id);
  if (!g) { console.warn(`${id}: no graph`); continue; }
  const ends = new Set();
  for (const e of g.edges) if (e.t === 'l') { ends.add(e.a); ends.add(e.b); }
  const pts = [...ends].map(i => g.nodes[i]).filter(n => n && Number.isFinite(n[2]));
  if (!pts.length) { console.warn(`${id}: no lifts`); continue; }
  const top = pts.reduce((m, n) => (n[2] > m[2] ? n : m)), bottom = pts.reduce((m, n) => (n[2] < m[2] ? n : m));
  const { regions, outside } = regionsOf(pts.map(n => [n[0], n[1]]), features);
  out[id] = {
    name: a.name,
    top: { lat: top[0], lon: top[1], ele: Math.round(top[2]) },
    bottom: { lat: bottom[0], lon: bottom[1], ele: Math.round(bottom[2]) },
    regions, outside,
  };
  console.log(`${id}: ${bottom[2]}–${top[2]} m, ${regions.join(' ') || 'no EAWS region'}${outside ? ` (${outside} of ${pts.length} stations outside)` : ''}`);
}
await writeFile(join(here, 'areas.json'), JSON.stringify(out, null, 1) + '\n');
