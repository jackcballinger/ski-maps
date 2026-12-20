// Grandvalira Resorts' other two areas, Pal Arinsal (palarinsal.com/en/resort/snow-report) and Ordino
// Arcalís (ordinoarcalis.com/en/resort/open-slopes): one page each, every lift and slope a badge,
//   <div class="badge …"><span class="badge__label">Setúria chairlift</span>
//     <span class="badge__icon has-tooltip" role="img" aria-label="Chairlift - Closed">
// the kind (Chairlift, Ski-tow, Ski lift, Mat, Cable-car; slopes are "Slope Red" and so on) and its state for
// today: Opened, Enabled, Partially opened, Opening foreseen, Closed, In maintenance, Winter equipment.
// Lift names carry their kind in English ("Setúria chairlift", "El Planell mat") or Catalan ("Telecadira
// Serra I", "Telecabina Tristaina"), which the map leaves off.
//
// In sources.json: { "reader": "grandvalira-resorts", "page": "https://www.palarinsal.com/en/resort/snow-report" }
import { get, lift, minutesNow, text } from '../lib/page.mjs';

const LIFTS = /^(chairlift|ski-tow|ski lift|mat|cable-car|gondola|telecabin|funicular)\b/i;
const TYPES = [[/^chair/i, 'chair_lift'], [/^(ski-tow|ski lift)/i, 'surface_lift'], [/^mat/i, 'magic_carpet'], [/^(cable|gondola|telecabin)/i, 'gondola']];
const OPEN = /^(opened|enabled|partially)/i;

export const plainName = n => n
  .replace(/\s+(chairlift|chair lift|button lift|ski-tow|ski lift|t-bar|mat|cable car|cable-car|gondola)$/i, '')
  .replace(/^(telecadira|telecabina|telesquí|telesqui|cinta)\s+/i, '')
  .trim();

export function parse(html, now) {
  const lifts = [];
  for (const badge of html.split(/<div class="badge\b/).slice(1)) {
    const label = badge.match(/badge__label">([\s\S]*?)<\/span>/);
    const aria = badge.match(/aria-label="([^"]*?) - ([^"]*)"/);
    if (!label || !aria || !LIFTS.test(aria[1])) continue;
    const name = plainName(text(label[1]));
    lifts.push(lift(name, OPEN.test(aria[2]) ? 'open' : 'closed', { type: TYPES.find(([re]) => re.test(aria[1]))?.[1] ?? null, now }));
  }
  return lifts;
}

export default async function read({ page, zone = 'Europe/Andorra' }) {
  return parse(await get(page), minutesNow(zone));
}
