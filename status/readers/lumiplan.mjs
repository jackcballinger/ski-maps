// bulletinv3.lumiplan.pro: the French resorts' own bulletins, as Lumiplan publishes them for the resorts'
// sites. open-piste republishes the same bulletins, but only a few times a day (on 2026-12-21 its copy was
// still from 06:00 at 15:00), so the app reads them from here, every quarter of an hour, instead.
//
// A page is one bulletin: "Mis à jour le 21/12/2026 à 14:56", then a div.POI_info per lift, piste or place,
// with its type as a picture (image/type/GONDOLA.svg, DOWNHILL_SKIING_RED.svg…), its name, its hours
// ("09:10 - 16:35") and its state as another picture (image/etats/lp_runway_trail_opened.svg…). The page
// is UTF-8 (whatever its meta tag says). The station is open-piste's slug for the resort (courchevel, val-thorens, deux-alpes…).
//
// Grooming isn't on the page: it's taken from open-piste's copy, by name, when that answers (it's set
// overnight, so a morning copy is as good as any).
//
// In sources.json: { "reader": "lumiplan", "station": "courchevel" }
import { get, text } from '../lib/page.mjs';

const STATES = { opened: 'open', closed: 'closed', scheduled: 'scheduled', delayed: 'delayed', out_period: 'out_of_period' };
// Lumiplan's lift types, as open-piste names them.
const LIFTS = {
  TRAM: 'cable_car', GONDOLA: 'gondola', CABRIOLET_GONDOLA: 'gondola', FUNITEL: 'gondola', TELEMIX: 'gondola',
  FUNICULAR: 'funicular', TRAIN: 'train', ELEVATOR: 'elevator', CHAIRLIFT: 'chairlift',
  DETACHABLE_CHAIRLIFT: 'detachable_chairlift', DETACHABLE_BUBBLE_CHAIRLIFT: 'detachable_chairlift',
  SURFACE_LIFT: 'surface_lift', ROPE_TOW: 'surface_lift', MAGIC_CARPET: 'magic_carpet',
};
const COLOURS = { GREEN: 'green', BLUE: 'blue', RED: 'red', BLACK: 'black' };

function state(name) {
  const s = name.replace(/^lp_runway_trail_/, '');
  if (STATES[s]) return STATES[s];
  return /hold|stop|wind/.test(s) ? 'on_hold' : null;
}

/** "Mis à jour le 21/12/2026 à 14:56" (French time) as an ISO time, or null. */
export function updated(html) {
  // (The "à" comes in two encodings on the same page, so anything short stands in for it.)
  const m = html.match(/Mis[\s\S]{1,8}?jour le (\d{2})\/(\d{2})\/(\d{4})[\s\S]{1,8}?(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, d, mo, y, h, mi] = m.map(Number);
  // Paris is UTC+1 in winter and +2 in summer: try both and keep the one that reads back right.
  for (const off of [1, 2]) {
    const t = new Date(Date.UTC(y, mo - 1, d, h - off, mi));
    const back = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);
    if (back === `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`) return t.toISOString();
  }
  return null;
}

/** A bulletin page as open-piste's shape: { lifts, pistes, updated }. */
export function parse(html) {
  const lifts = [], pistes = [];
  for (const block of html.split('class="POI_info"').slice(1)) {
    const type = block.match(/image\/type\/([A-Z0-9_]+)\.svg" class="img_type/)?.[1];
    const name = text(block.match(/<span class="nom">([\s\S]*?)<\/span>/)?.[1] ?? '').replace(/\.+$/, '').trim();
    const st = block.match(/image\/etats\/([a-z_]+)\.svg" class="img_status" alt="statut ouverture"/)?.[1];
    const status = st ? state(st) : null;
    if (!type || !name || !status) continue;
    const times = [...(block.match(/<div class="heure">([\s\S]*?)<\/div>/)?.[1] ?? '').matchAll(/(\d{2}:\d{2})/g)].map(x => x[1]);
    const [opening_time, closing_time] = times.length >= 2 ? times : [null, null];
    if (LIFTS[type]) lifts.push({ name, lift_type: LIFTS[type], status, opening_time, closing_time });
    else if (type.startsWith('DOWNHILL_SKIING') || type === 'LINK') {
      pistes.push({ name, difficulty: COLOURS[type.split('_').pop()] ?? null, activity_type: 'downhill', status, opening_time, closing_time, grooming: 'unknown' });
    } else if (/^(BOARDERCROSS|SNOWPARK|SLEDDING|FUN_ZONE|SKI_TOURING|SNOWSHOE|FREERIDE|CROSS_COUNTRY)/.test(type)) {
      pistes.push({ name, difficulty: null, activity_type: 'other', status, opening_time, closing_time, grooming: 'unknown' });
    }
  }
  return { lifts, pistes, updated: updated(html) };
}

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export default async function read({ station }) {
  const res = await fetch(`https://bulletinv3.lumiplan.pro/bulletin.php?station=${encodeURIComponent(station)}&lang=fr&isSoir=false`, {
    headers: { 'User-Agent': process.env.LIFTIE_USER_AGENT || 'Pisteur lift status (github.com/jackcballinger/ski-maps)' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`lumiplan ${station}: HTTP ${res.status}`);
  const html = new TextDecoder('utf-8').decode(await res.arrayBuffer());
  if (/Bulletin indisponible/.test(html) && !html.includes('POI_info')) throw new Error(`lumiplan ${station}: no bulletin`);
  const out = parse(html);
  try {
    const op = await get(`https://open-piste.raed.dev/resorts/${encodeURIComponent(station)}`, { json: true });
    const groomed = new Map((op.pistes ?? []).map(p => [plain(String(p.name ?? '')), p.grooming]));
    for (const p of out.pistes) p.grooming = groomed.get(plain(p.name)) ?? 'unknown';
  } catch { /* grooming stays unknown */ }
  return out;
}
