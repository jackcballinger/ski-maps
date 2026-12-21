// Sites built on the "cdh-viewer" WordPress plugin (pila.it's "Apertura piste e impianti"): a table
// <table class="cdh-lift-table … cdh-table-desktop"> with a row per lift, its name after its number
// ("4 - Couis - Platta de Grevon"), "Aperto" or "Chiuso", and an <img alt="gondola"> for its type.
// "Aperto" means running today. It gives no hours.
//
// In sources.json: { "reader": "cdh-viewer", "page": "https://pila.it/tempo-reale/apertura-piste-impianti/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = { gondola: 'gondola', chairlift: 'chair_lift', cablecar: 'cable_car', tapis: 'magic_carpet', skilift: 'surface_lift', draglift: 'surface_lift' };

export function parse(html, now) {
  const start = html.indexOf('cdh-lift-table');
  if (start < 0) throw new Error('no lift table on the page');
  const end = html.indexOf('cdh-table-mobile', start);
  const table = html.slice(start, end < 0 ? undefined : end);
  const lifts = [];
  for (const m of table.matchAll(/<div class="xs-pl5">([\s\S]*?)<\/div>\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>\s*(?:<img[^>]*alt="([^"]*)")?/g)) {
    const name = text(m[1]).replace(/^\d+[a-z]?\s*-\s*/i, '');
    const state = text(m[2]);
    if (!name || !state) continue;
    lifts.push(lift(name.replace(/\s+-\s+/g, ' - '), /^aperto/i.test(state) ? 'open' : 'closed', { type: TYPES[m[3]] ?? m[3] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone));
}
