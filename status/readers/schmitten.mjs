// schmitten.at's "Geöffnete Anlagen und Pisten" (Schmittenhöhe, Zell am See): a table row per lift with
// an icon-status-offen (open) or other state icon, its number and name ("7 Schmittenhöhebahn"), its kind
// and its hours. Where the hours change in the season, the period running now comes first. The lifts are
// the first tab (id="tab-text-img"); the next ones list pistes, walks and the like.
//
// In sources.json: { "reader": "schmitten", "page": "https://www.schmitten.at/de/Winter-Bergerlebnis/Skifahren/Geoeffnete-Anlagen-und-Pisten" }
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const start = html.indexOf('id="tab-text-img"');
  if (start < 0) throw new Error('no lifts tab on the page');
  const end = html.indexOf('id="tab-table"', start);
  const lifts = [];
  for (const m of html.slice(start, end < 0 ? undefined : end).matchAll(/<td class="state-icon-container">\s*<i class="icon icon-status-([a-z-]+)[^"]*"[^>]*><\/i>\s*<\/td>\s*<td>([^<]*)<\/td>\s*<td class="anlagen-icon-container">([\s\S]*?)<\/td>\s*<td>([\s\S]*?)<\/td>/g)) {
    const name = text(m[2]).replace(/^\d{1,3}\s+/, '');
    const type = m[3].match(/aria-description="([^"]*)"/)?.[1] ?? null;
    if (name) lifts.push(lift(name, m[1] === 'offen' ? 'open' : 'closed', { hours: hours(text(m[4])), type, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
