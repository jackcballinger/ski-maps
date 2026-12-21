// Fnugg (fnugg.no), where Norwegian ski resorts keep their lift status, and which their own sites show
// (skigeilo.no names its Fnugg resort id in its page settings). https://api.fnugg.no/get/resort/<id>
// answers with the resort as JSON, its lifts under lifts.list: { name, status } with status "1" open and
// "0" closed. Names lead with the lift's area letter ("D-Geiloheisen ekspress"), which piste maps leave
// out, so it's dropped. No hours by lift, so an open one keeps a usual day. robots.txt allows everything.
//
// In sources.json: { "reader": "fnugg", "resort": 4, "zone": "Europe/Oslo" }
import { get, lift, minutesNow, unique } from '../lib/page.mjs';

const TYPES = [[/skibånd|skibaand/i, 'magic_carpet']];

export function parse(doc, now) {
  const lifts = [];
  for (const l of (doc?._source ?? doc)?.lifts?.list ?? []) {
    const name = String(l.name ?? '').replace(/^[A-ZÆØÅ]{1,2}\s*-\s*/, '').trim();
    if (!name || (l.status !== '1' && l.status !== '0')) continue;
    lifts.push(lift(name, l.status === '1' ? 'open' : 'closed', { type: TYPES.find(([re]) => re.test(name))?.[1] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ resort, zone = 'Europe/Oslo' }) {
  return parse(await get(`https://api.fnugg.no/get/resort/${encodeURIComponent(resort)}`, { json: true }), minutesNow(zone));
}
