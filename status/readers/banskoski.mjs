// Bansko's "Lifts and ski slopes" panel (banskoski.com/en/page/lifts-and-ski-slopes): a row per lift
// and per slope, <span class="image"> with an icon, <span class="title"> with the name and
// <span class="status"> with open.png or close.png. Lifts' icons are /uploads/icons/lift_…, slopes'
// numbers. "open" means running today. It gives no hours.
//
// In sources.json: { "reader": "banskoski", "page": "https://www.banskoski.com/en/page/lifts-and-ski-slopes", "zone": "Europe/Sofia" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = { cabina: 'gondola', 4: 'chair_lift', 6: 'chair_lift', 2: 'chair_lift', kotva_panica: 'surface_lift' };

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<span class="image"><img[^>]*src="[^"]*\/icons\/lift_([a-z0-9_]+?)-01\.png"[^>]*><\/span>\s*<span class="title">([\s\S]*?)<\/span>\s*<span class="status"><img[^>]*src="[^"]*\/icons\/(open|close)\.png"/g)) {
    const name = text(m[2]);
    if (name) lifts.push(lift(name, m[3] === 'open' ? 'open' : 'closed', { type: TYPES[m[1]] ?? null, now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Sofia' }) {
  return parse(await get(page), minutesNow(zone));
}
