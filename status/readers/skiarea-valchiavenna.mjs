// Skiarea Valchiavenna (Madesimo & Campodolcino), skiareavalchiavenna.it/impianti-ski/: a card per lift,
// a <span class="stato-aperto|stato-chiuso"> then the name in an <h5>. Lifts shut for the season say so
// after their name ("Groppera Chiuso per la stagione 26/27"), which is dropped. "Aperto" means running
// today. It gives no hours.
//
// In sources.json: { "reader": "skiarea-valchiavenna", "page": "https://www.skiareavalchiavenna.it/impianti-ski/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<span class="stato-(aperto|chiuso)">[\s\S]{0,1500}?<h5 class="elementor-heading-title[^"]*">([\s\S]*?)<\/h5>/g)) {
    const name = text(m[2]).replace(/\s+chius[oa]\b.*$/i, '');
    if (name) lifts.push(lift(name, m[1] === 'aperto' ? 'open' : 'closed', { now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Rome' }) {
  return parse(await get(page), minutesNow(zone));
}
