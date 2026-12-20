// Micado's "SkigebieteManager" (micado.cc), behind the lift lists of several Austrian resorts' sites:
// KitzSki, Damüls-Mellau, SkiWelt and others. Each site asks itself for
// …/SkigebieteManager/Micado.SkigebieteManager.Plugin.FacilityApi/ListFacilities.api with its own
// client and region, and gets every lift back as JSON.
//
// In sources.json: { "reader": "micado", "api": "<that address>", "client": "https://sgm.kitzski.at", "region": "kitzski" }
// (kitzski.at reaches it as /webapi/micadoweb?api=SkigebieteManager/…, damuels-mellau.at as /SkigebieteManager/….)
//
// A title can start with the lift's code ("A1 Hahnenkammbahn"), which is dropped.
// status 1 is running today, anything else not; openingHours is "08:30 - 16:00" or empty.
import { get, hours, lift, minutesNow, uncoded } from '../lib/page.mjs';

// Micado's lift types, in open-piste's words.
const TYPES = [[/^conveyor/, 'magic_carpet'], [/^draglift/, 'surface_lift'], [/^chairlift/, 'chair_lift'],
  [/cablecar/, 'cable_car'], [/ropeway|gondola/, 'gondola'], [/funicular/, 'funicular']];

export function parse(data, now) {
  const facilities = data?.facilities;
  if (!Array.isArray(facilities)) throw new Error('no facilities in the reply');
  return facilities.filter(f => f.title).map(f => lift(uncoded(f.title.trim()), f.status === 1 ? 'open' : 'closed', {
    hours: hours(f.openingHours), type: TYPES.find(([re]) => re.test(f.type ?? ''))?.[1] ?? f.typename ?? null, now,
  }));
}

export default async function read({ api, client, region, type = 'lift', lang = 'en', season, zone = 'Europe/Vienna' }) {
  const q = new URLSearchParams({ client, region, type, lang, ...(season && { season }) });
  const url = `${api}${api.includes('?') ? '&' : '?'}${q}`;
  return parse(await get(url, { json: true }), minutesNow(zone));
}
