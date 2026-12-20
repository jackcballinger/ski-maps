// Resort sites built on webxpress's TYPO3 feratel extension (stubaier-gletscher.com's "Geöffnete Anlagen"):
// a table row per facility, the lifts' marked by an <img class="liftIcon">, with a fa-check or fa-xmark
// icon for open or closed and the name in the next cell. It gives no hours.
//
// In sources.json: { "reader": "webx-feratel", "page": "https://www.stubaier-gletscher.com/stubai-live/geoeffnete-anlagen/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<tr>\s*<td>\s*<i class="fa-solid fa-(check|xmark)"><\/i>\s*<\/td>\s*<td>\s*<img class="liftIcon"[^>]*>\s*<\/td>\s*<td>([\s\S]*?)<\/td>/g)) {
    const name = text(m[2]);
    if (name) lifts.push(lift(name, m[1] === 'check' ? 'open' : 'closed', { now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
