// corvatsch-diavolezza.ch's "Facilities and slopes" (Corvatsch-Furtschellas and Diavolezza-Lagalb): an
// "offer offer--open" or "offer offer--closed" block per facility, its name and, under it, its kind
// ("LSB" cable car, "SSB 4" chair, "Skl" drag lift). Snow parks, trails and the like are left out by kind.
// It gives departure times rather than hours.
//
// In sources.json: { "reader": "corvatsch-diavolezza", "page": "https://www.corvatsch-diavolezza.ch/en/current-news/facilities-and-slopes" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const LIFT_KINDS = /^(LSB|PB|GB|EUB|KSB|SSB|SB|Skl|SL|Magic Carpet|Pony|Standseilbahn|Funi)/i;

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<div class="offer offer--([a-z-]+)">\s*<div class="grid-x grid-padding-x">\s*<div class="small-2 medium-1 cell">[\s\S]*?<p class="margin-bottom-none">([\s\S]*?)<br>\s*<span class="description color-gray">([\s\S]*?)<\/span>/g)) {
    const [name, kind] = [text(m[2]), text(m[3])];
    if (name && LIFT_KINDS.test(kind)) lifts.push(lift(name, m[1] === 'open' ? 'open' : 'closed', { type: kind, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Zurich' }) {
  return parse(await get(page), minutesNow(zone));
}
