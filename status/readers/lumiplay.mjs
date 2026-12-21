// Lumiplan's interactive maps (public.lumiplay.link), for French resorts whose Lumiplan bulletin isn't under
// open-piste's name for them. A map often covers several resorts (Evasion Mont-Blanc's has Megève, Combloux,
// Les Contamines…) and doesn't say which lift is whose, so the resort's own lifts and pistes are the ones
// open-piste lists for it (its slug): their names pick them out of the map, and the map gives their live
// state (OPEN, CLOSED, FORECAST, DELAYED, OUT_OF_PERIOD…) and hours.
//
// In sources.json: { "reader": "lumiplay", "map": "<uuid>", "resort": "<open-piste slug>" }
import { get } from '../lib/page.mjs';

const STATES = { OPEN: 'open', CLOSED: 'closed', FORECAST: 'scheduled', DELAYED: 'delayed', OUT_OF_PERIOD: 'out_of_period',
  OUT_OF_PERIOD_SEASON_ENDING: 'out_of_period', CLOSED_CONTEST: 'closed' };
const LIFTS = { TRAM: 'cable_car', GONDOLA: 'gondola', CABRIOLET_GONDOLA: 'gondola', FUNITEL: 'gondola', FUNICULAR: 'funicular',
  CHAIRLIFT: 'chairlift', DETACHABLE_CHAIRLIFT: 'detachable_chairlift', DETACHABLE_BUBBLE_CHAIRLIFT: 'detachable_chairlift',
  SURFACE_LIFT: 'surface_lift', ROPE_TOW: 'surface_lift', MAGIC_CARPET: 'magic_carpet' };
const COLOURS = { GREEN: 'green', BLUE: 'blue', RED: 'red', BLACK: 'black' };

export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').replace(/^(tc|tcd|tsd|tsf|ts|tk|tph|tapis|fil neige|teleski|telesiege|telecabine)( (de la|des|du|de|d))? /, '').trim();

/** The map's items that open-piste lists for the resort, as open-piste's shape. */
export function parse(staticDoc, dynamicDoc, resort) {
  const state = new Map((dynamicDoc?.items ?? []).map(i => [i.id, i]));
  const liftNames = new Set((resort?.lifts ?? []).map(l => plain(l.name)));
  const pisteNames = new Set((resort?.pistes ?? []).map(p => plain(p.name)));
  const lifts = [], pistes = [];
  for (const { data } of staticDoc?.items ?? []) {
    const name = String(data?.name ?? '').trim().replace(/\.+$/, '');
    const s = state.get(data?.id);
    const status = STATES[s?.openingStatus];
    if (!name || !status) continue;
    const hours = (s.openingTimesReal ?? data.openingTimesTheoretic)?.[0];
    const [opening_time, closing_time] = [hours?.beginTime ?? null, hours?.endTime ?? null];
    if (data.type === 'LIFT' && liftNames.has(plain(name))) lifts.push({ name, lift_type: LIFTS[data.liftType] ?? null, status, opening_time, closing_time });
    else if (data.type === 'TRAIL' && pisteNames.has(plain(name))) {
      pistes.push({ name, difficulty: COLOURS[data.trailLevel] ?? null, activity_type: data.trailType === 'DOWNHILL_SKIING' ? 'downhill' : 'other',
        status, opening_time, closing_time, grooming: s.groomingStatus === 'GROOMED' ? 'groomed' : 'unknown' });
    }
  }
  return { lifts, pistes };
}

export default async function read({ map, resort }) {
  const base = `https://public.lumiplay.link/interactive-map/v1/map/${map}`;
  const [staticDoc, dynamicDoc, op] = await Promise.all([
    get(`${base}/staticPoiData?lang=fr`, { json: true }), get(`${base}/dynamicPoiData?lang=fr`, { json: true }),
    get(`https://open-piste.raed.dev/resorts/${encodeURIComponent(resort)}`, { json: true }),
  ]);
  return parse(staticDoc, dynamicDoc, op);
}
