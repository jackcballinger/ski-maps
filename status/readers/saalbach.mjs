// saalbach.com's "Lifts and pistes" page for the Skicircus Saalbach Hinterglemm Leogang Fieberbrunn:
// the lifts tab (before id="pisten") lists each lift as an icon with state-open or state-close and
// its code and name ("A1 Schattberg X-press I"). It gives no hours.
//
// In sources.json: { "reader": "saalbach", "page": "https://www.saalbach.com/en/live-info/lifts-and-pistes" }
import { get, lift, minutesNow, text, uncoded, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const end = html.indexOf('id="pisten"');
  const lifts = [];
  for (const m of html.slice(0, end < 0 ? undefined : end).matchAll(/class="[^"]*\bstate state-(open|close)\b[^"]*"[^>]*><\/span>\s*<\/div>\s*<div class="col-xs-10">([\s\S]*?)<\/div>/g)) {
    // "A1" in its own span before the name: the lift's code, which the map leaves out.
    const name = uncoded(text(m[2]));
    if (name) lifts.push(lift(name, m[1] === 'open' ? 'open' : 'closed', { now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
