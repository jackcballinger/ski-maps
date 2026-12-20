// Bormio: bormioski.eu/info-impianti-e-piste/ has a table of lifts for each of its ski areas (Bormio, and
// Cima Piazzi-San Colombano), each a panel:
//   <div class="gp-impianti__panel …" data-gp-impianti-panel="Bormio"> … <tr>
//     <td …><span class="gp-impianti__badge gp-impianti__badge--open">…Aperto</span></td>
//     <td data-label="Nome impianto">1 Bormio - Bormio 2000</td> <td data-label="Tipo">…<span>Cabinovia</span></td>
//     <td data-label="Orari di servizio">08:30 – 17:00</td> …
// Aperto (open today) or Chiuso. The number in front is the lift's on the piste map; the map doesn't use it.
// The site asks crawlers to wait 10 s between pages; this is one page.
//
// In sources.json: { "reader": "bormio", "page": "https://www.bormioski.eu/info-impianti-e-piste/", "panels": ["Bormio"] }
import { get, hours, lift, minutesNow, text } from '../lib/page.mjs';

const TYPES = [[/cabinovia/i, 'gondola'], [/funivia/i, 'cable_car'], [/seggiovia/i, 'chair_lift'], [/sciovia|skilift/i, 'surface_lift'], [/tappeto/i, 'magic_carpet']];

export function parse(html, now, { panels = null } = {}) {
  const lifts = [];
  for (const panel of html.split(/<div class="gp-impianti__panel\b/).slice(1)) {
    const name = panel.match(/data-gp-impianti-panel="([^"]*)"/)?.[1];
    if (panels && !panels.includes(name)) continue;
    for (const row of panel.split(/<tr>/).slice(1)) {
      const state = row.match(/gp-impianti__badge--([a-z]+)/)?.[1];
      const cell = label => text(row.match(new RegExp(`data-label="${label}"[^>]*>([\\s\\S]*?)</td>`))?.[1] ?? '');
      const n = cell('Nome impianto').replace(/^\d+[a-z]?\s*(-\s*)?/i, '').trim();
      if (!state || !n) continue;
      const type = cell('Tipo');
      lifts.push(lift(n, state === 'open' ? 'open' : 'closed', {
        hours: hours(cell('Orari di servizio')), type: TYPES.find(([re]) => re.test(type))?.[1] ?? (type || null), now,
      }));
    }
  }
  return lifts;
}

export default async function read({ page, panels, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone), { panels });
}
