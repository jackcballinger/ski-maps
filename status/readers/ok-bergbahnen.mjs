// ok-bergbahnen.com's lift and piste status for Oberstdorf and the Kleinwalsertal (Fellhorn/Kanzelwand,
// Nebelhorn, Söllereck, Ifen, Walmendingerhorn, Heuberg): per mountain a panel of groups, the one
// titled "lifts:" listing each lift's name and an okb-status__tag--green ("open") or --red tag. No hours.
//
// In sources.json: { "reader": "ok-bergbahnen", "page": "https://www.ok-bergbahnen.com/en/info-service/anlagen-pistenstatus/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const group of html.split(/class="okb-status__panel-group"/).slice(1)) {
    const title = group.match(/okb-status__panel-title[^>]*>([^<]*)</);
    if (!title || !/^(lifts|anlagen|liften)\b/i.test(text(title[1]))) continue;
    for (const m of group.matchAll(/okb-status__panel-name">([\s\S]*?)<\/span>\s*<span class="[^"]*okb-status__tag--([a-z]+)"/g)) {
      const name = text(m[1]);
      if (name) lifts.push(lift(name, m[2] === 'green' ? 'open' : 'closed', { now }));
    }
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Berlin' }) {
  return parse(await get(page), minutesNow(zone));
}
