// Resort sites on webxpress's TYPO3 feratel extension in its older table form (badkleinkirchheim.com's
// "Slopes & lifts"): a <table class="lift"> with a row per lift, an fa-check or fa-times icon for open or
// closed, and the name, which starts with the lift's number on the piste map ("1 Kaiserburgbahn I").
// The last column is the season, not the day's hours, so an open lift keeps a usual skiing day.
//
// In sources.json: { "reader": "webx-feratel-table", "page": "https://www.badkleinkirchheim.com/en/skiing-area/slopes-lifts/" }
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

export function parse(html, now) {
  const table = html.match(/<table class="lift">([\s\S]*?)<\/table>/);
  if (!table) throw new Error('no lift table on the page');
  const lifts = [];
  for (const row of table[1].split(/<tr[\s>]/).slice(1)) {
    const state = row.match(/<i class="fa fa-(check|times)"/);
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => text(m[1]));
    const name = (cells[2] ?? '').replace(/^\d{1,3}[a-z]?\s+/, '');
    if (state && name) lifts.push(lift(name, state[1] === 'check' ? 'open' : 'closed', { now }));
  }
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
