// Skijališta Srbije's "Prohodnost staza i rad žičara" pages (skijalistasrbije.rs, the state company
// running Kopaonik, Stara planina and others): a Drupal table row per lift with its type
// (views-field-field-tip-icare), today's hours (date-display-start / -end) and "U funkciji" Da or Ne
// (views-field-field-u-funkciji). "Da" means running today. Slopes' rows have no "U funkciji" cell;
// rows for the bobsleigh, zipline, tubing, snow park and children's park are left out.
//
// In sources.json: { "reader": "skijalista-srbije", "page": "https://www.skijalistasrbije.rs/sr/prohodnost-staza-i-rad-zicara-kopaonik", "zone": "Europe/Belgrade" }
import { get, lift, minutesNow, text } from '../lib/page.mjs';

// Their lift types (četvorosed, šestosed: chairlifts), in open-piste's words.
const TYPES = [[/sed/i, 'chair_lift'], [/gondola/i, 'gondola'], [/ski lift/i, 'surface_lift'], [/traka/i, 'magic_carpet']];

export function parse(html, now) {
  const lifts = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const r = row[1];
    const cell = c => { const m = r.match(new RegExp(`views-field-${c}[^"]*"[^>]*>([\\s\\S]*?)</td>`)); return m ? m[1] : null; };
    const working = cell('field-u-funkciji');
    if (working === null) continue;
    const name = text(cell('title') ?? '');
    const type = text(cell('field-tip-icare') ?? '');
    const kind = TYPES.find(([re]) => re.test(type))?.[1];
    if (!name || !kind) continue;
    const start = cell('field-radni-sati')?.match(/date-display-start">(\d{2}:\d{2})</)?.[1];
    const end = cell('field-radni-sati')?.match(/date-display-end">(\d{2}:\d{2})</)?.[1];
    lifts.push(lift(name, /^da$/i.test(text(working)) ? 'open' : 'closed', { hours: start && end ? [start, end] : null, type: kind, now }));
  }
  return lifts;
}

export default async function read({ page, zone = 'Europe/Belgrade' }) {
  return parse(await get(page), minutesNow(zone));
}
