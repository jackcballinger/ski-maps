// SkiStar's resorts (Åre, Trysil, Sälen, Hemsedal, Vemdalen): skistar.com's "weather and slopes" page
// for a resort loads each of its areas' lifts and slopes from
// /en/ski-destinations/<resort>/winter-in-<resort>/weather-and-slopes/<area>/SimpleView/, a piece of
// HTML with every lift as
//   <li class="c-lpv-list__item"> … <div class="c-lpv-list__item-icon c-lpv-list__lift-icon"><div …>Å31</div></div>
//     <div class="c-lpv-list__item-name">VM6:an</div>
//     <div class="c-lpv-list__item-status c-lpv-list__item-status--is-open"><span>Open</span><span>9:30 – 15:00</span></div>
// "Open" with today's hours, or "Closed". Slopes have a slope icon instead, and are skipped. A lift is
// listed twice when it's also under "Deviations".
//
// In sources.json: { "reader": "skistar", "pages": ["<SimpleView address>", …], "zone": "Europe/Stockholm",
//   "coded": true }. The map names some resorts' lifts with SkiStar's code in front ("Å31 - VM6:an" in Åre,
// "F2 Toppekspressen" in Trysil): "coded" gives the code and name joined with " - ", "coded": " " with a space.
import { get, hours, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now, { coded = false } = {}) {
  const lifts = [];
  for (const item of html.split(/<li class="c-lpv-list__item\b/).slice(1)) {
    const code = item.match(/c-lpv-list__lift-icon[\s"][^>]*>\s*<div[^>]*>([^<]*)<\/div>/);
    if (!code) continue;                                        // a slope
    const name = text(item.match(/c-lpv-list__item-name"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '');
    const st = item.match(/c-lpv-list__item-status--is-([a-z-]+)"[^>]*>([\s\S]*?)<\/div>/);
    if (!name || !st) continue;
    const c = text(code[1]), sep = coded === true ? ' - ' : coded || null;
    lifts.push(lift(sep && c ? `${c}${sep}${name}` : name, st[1] === 'open' ? 'open' : 'closed', { hours: hours(text(st[2]).replace(/&ndash;/g, '–')), now }));
  }
  return unique(lifts);
}

export default async function read({ pages, zone = 'Europe/Stockholm', coded = false }) {
  const lifts = [];
  // One page at a time, a moment apart.
  for (const page of pages) {
    if (lifts.length) await new Promise(ok => setTimeout(ok, 1500));
    lifts.push(...parse(await get(page), minutesNow(zone), { coded }));
  }
  return unique(lifts);
}
