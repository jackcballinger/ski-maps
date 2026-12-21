// Resort sites whose pages (Micado's, micado.cc) carry the lift list in the page's own data, as
// wildkogel-arena.at's "Facilities & slopes": "allFacilities":[{ title, type, status, … }] inside an
// escaped JSON string, once for the pistes and once for the lifts (each twice). Pistes are left out by
// type. status 1 is running today, anything else not. It gives no hours.
//
// In sources.json: { "reader": "micado-facilities", "page": "https://www.wildkogel-arena.at/en/mountain-lifts-wildkogel/facilities-slopes.html" }
import { get, lift, minutesNow, unique } from '../lib/page.mjs';

const TYPES = [[/^conveyor|^babylift/, 'magic_carpet'], [/^draglift/, 'surface_lift'], [/^chairlift/, 'chair_lift'],
  [/cablecar/, 'cable_car'], [/ropeway|gondola/, 'gondola'], [/funicular/, 'funicular']];
const NOT_LIFTS = /piste|skiroute|route|trail|toboggan|rodel|hiking|loipe/i;

/** Each "allFacilities" array in the page, read out of the escaped JSON it sits in. */
function arrays(html) {
  const out = [];
  for (const m of html.matchAll(/\\"allFacilities\\":\[/g)) {
    let depth = 0, i = m.index + m[0].length - 1;
    for (; i < html.length; i++) {
      if (html[i] === '[') depth++;
      else if (html[i] === ']' && --depth === 0) break;
    }
    out.push(JSON.parse(html.slice(m.index + m[0].length - 1, i + 1).replace(/\\\\/g, '\u0000').replace(/\\"/g, '"').replace(/\u0000/g, '\\')));
  }
  return out;
}

export function parse(html, now) {
  const lifts = [];
  for (const list of arrays(html)) for (const f of list) {
    const name = (f.title ?? '').trim();
    if (!name || NOT_LIFTS.test(f.type ?? '')) continue;
    lifts.push(lift(name, f.status === 1 ? 'open' : 'closed', { type: TYPES.find(([re]) => re.test(f.type ?? ''))?.[1] ?? null, now }));
  }
  if (!lifts.length) throw new Error('no lifts in the page\'s "allFacilities"');
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
