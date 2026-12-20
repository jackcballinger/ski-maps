// skigastein.com's "Lifte & Pisten": a table row per lift with an openlifts or closedlifts mark, an icon,
// its number and name ("1 Schlossalmbahn I") and its hours ("08:30 - 15:30"). Covers Schlossalm-Angertal-
// Stubnerkogel, Sportgastein, Graukogel and Dorfgastein-Großarl.
//
// In sources.json: { "reader": "gastein", "page": "https://www.skigastein.com/lifte-pisten-winter/" }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<tr>\s*<td>\s*<div class="(open|closed)lifts"[^>]*>\s*<\/div>\s*<\/td>\s*<td>\s*<div class="lifticon">[\s\S]*?<\/td>\s*<td>([^<]*)<\/td>([\s\S]*?)<\/tr>/g)) {
    // The number the resort's map gives the lift goes; ours names it without.
    const name = text(m[2]).replace(/^\d{1,3}\s+/, '').replace(/\s+/g, ' ');
    if (name) lifts.push(lift(name, m[1] === 'open' ? 'open' : 'closed', { hours: hours(text(m[3])), now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
