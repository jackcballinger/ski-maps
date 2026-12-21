// Pontedilegno-Tonale's lift page (pontedilegnotonale.com, "Panoramica degli impianti"): a table row
// per lift, <tr class="pagina-live-overview__row is-open|is-closed">, the name in <td data-label="Nome">.
// "is-open" means running today (the page says so late in the evening too). It gives no hours.
//
// In sources.json: { "reader": "pontedilegno-tonale", "page": "https://www.pontedilegnotonale.com/it/ponte-di-legno-tonale-sci/impianti/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<tr class="pagina-live-overview__row is-(open|closed)"[\s\S]*?<td data-label="Nome">([\s\S]*?)<\/td>/g)) {
    const name = text(m[2]);
    if (name) lifts.push(lift(name, m[1] === 'open' ? 'open' : 'closed', { now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone));
}
