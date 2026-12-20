// davos.ch, Davos Klosters' site: a headless TYPO3 whose pages come as JSON from api.davos.ch. The
// lifts and pistes report is a "spotintegrations_reports" element with a "lifts" tab, the lifts in
// groups by mountain (Parsenn, Jakobshorn, Madrisa…), each with status OPEN or CLOSED and its hours.
//
// In sources.json: { "reader": "davos", "page": "https://api.davos.ch/en/discover/…/lifts-and-piste-report" }
import { get, hours, lift, minutesNow } from '../lib/page.mjs';

const TYPES = { LIFT_FUNICULAR: 'funicular', LIFT_PENDELBAHN: 'cable_car', LIFT_GONDOLA: 'gondola', LIFT_CHAIRLIFT: 'chair_lift', LIFT_SKILIFT: 'surface_lift' };

// The report names a lift with its type after a bar ("Totalp | 4-seater chairlift"), a section after
// its route ("Klosters – Gotschnaboden I 1st section gondola") or its type before or after it
// ("T-bar Lift Glatteggen", "Albeina II (T-bar Lift)"); the map names it without.
export const plainer = name => name.split(' | ')[0]
  .replace(/\s+I\s+\d(st|nd|rd|th) section\b.*$/, '')
  .replace(/\s*\((Platter|T-bar) Lift\)$/i, '')
  .replace(/^(T-bar Lift|Schlepplift|Sessellift|Standseilbahn|\d ?seater (Chairlift|gondola lift)) /i, '')
  .trim();

export function parse(page, now) {
  const lifts = [];
  for (const el of page?.content ?? []) {
    if (el.type !== 'spotintegrations_reports') continue;
    for (const tab of el.content?.tabs ?? []) {
      if (tab.key !== 'lifts') continue;
      for (const group of tab.content ?? []) for (const it of group.items ?? []) {
        if (!it.title || !it.status) continue;
        lifts.push(lift(plainer(it.title.trim()), it.status === 'OPEN' ? 'open' : 'closed', { hours: hours(it.operatingHours), type: TYPES[it.type] ?? it.typeName ?? null, now }));
      }
    }
  }
  return lifts;
}

export default async function read({ page, zone = 'Europe/Zurich' }) {
  return parse(await get(page, { json: true }), minutesNow(zone));
}
