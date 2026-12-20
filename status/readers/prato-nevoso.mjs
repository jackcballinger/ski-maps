// Prato Nevoso's live page (pratonevoso.com/inverno/live/aperture/), which also gives Frabosa Soprana's
// lifts (Mondolè Ski; Artesina publishes none): an <li class="pn-bulletin-row" data-state="open|closed"
// data-kind="lifts|slopes"> per lift and slope, the name in <strong> after its code ("P4 Caudano").
// "open" means running today. It gives no hours.
//
// In sources.json: { "reader": "prato-nevoso", "page": "https://pratonevoso.com/inverno/live/aperture/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = { tappeto: 'magic_carpet', seggiovia: 'chair_lift', telecabina: 'gondola', sciovia: 'surface_lift' };

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<li class="pn-bulletin-row"[^>]*data-state="([a-z]+)"[^>]*data-kind="lifts"[^>]*>([\s\S]*?)<\/li>/g)) {
    const name = text(m[2].match(/<strong>([\s\S]*?)<\/strong>/)?.[1] ?? '');
    const type = text(m[2].match(/pn-bulletin-type"><span>([\s\S]*?)<\/span>/)?.[1] ?? '').toLowerCase();
    if (name) lifts.push(lift(name, m[1] === 'open' ? 'open' : 'closed', { type: TYPES[type] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone));
}
