// saas-fee.ch's "Open lifts" (all of the Saastal: Saas-Fee, Saas-Grund, Saas-Almagell, Saas-Balen): a card
// per facility, the lifts' with data-type="lift" and class "anlage-item … status-open|status-closed",
// the name in <h6 class="header"> and the kind as an icon's title. It gives no hours.
//
// In sources.json: { "reader": "saas-fee", "page": "https://www.saas-fee.ch/en/open-lifts/all" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<div data-type="lift"[^>]*>\s*<div class="anlage-item [^"]*\bstatus-([a-z_-]+) type-lift">([\s\S]*?)<h6 class="header">([\s\S]*?)<\/h6>/g)) {
    const name = text(m[3]);
    const type = m[2].match(/title='([^']*)'/)?.[1]?.split(' / ')[1] ?? null;
    if (name) lifts.push(lift(name, m[1] === 'open' ? 'open' : 'closed', { type, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Zurich' }) {
  return parse(await get(page), minutesNow(zone));
}
