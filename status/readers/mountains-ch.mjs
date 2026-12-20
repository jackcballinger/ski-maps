// mountains.ch's "Facilities" (Engadin St. Moritz Mountains: Corviglia, and Muottas Muragl): a Next.js page
// whose data comes in self.__next_f.push([1, "…"]) chunks. Joined, they hold the infosnow lift lists,
// "lifts": { "count", "open", "items": [{ name, state, operationToday: { start, end } }] }. state 1 is
// in service; others (7, out of service) aren't.
//
// In sources.json: { "reader": "mountains-ch", "page": "https://www.mountains.ch/en/facilities" }
import { get, lift, minutesNow, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const stream = [...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)].map(m => JSON.parse(`"${m[1]}"`)).join('');
  const lifts = [];
  for (const m of stream.matchAll(/"lifts":\{"count"/g)) {
    // The object that starts here, read to its closing brace.
    let depth = 0, i = m.index + 8, inString = false;
    for (; i < stream.length; i++) {
      const c = stream[i];
      if (inString) { if (c === '\\') i++; else if (c === '"') inString = false; }
      else if (c === '"') inString = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) break;
    }
    const { items = [] } = JSON.parse(stream.slice(m.index + 8, i + 1));
    for (const l of items) {
      const t = l.operationToday;
      lifts.push(lift(l.name.trim(), l.state === 1 ? 'open' : 'closed', { hours: t?.start && t?.end ? [t.start, t.end] : null, now }));
    }
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Zurich' }) {
  return parse(await get(page), minutesNow(zone));
}
