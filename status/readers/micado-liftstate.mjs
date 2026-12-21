// Resort sites built on Micado's newer web components (micado.cc), as hochkoenig.at's "Cable cars
// live": a <mski-core-liftstate> per village, each carrying its lifts as JSON in a
// <script type="application/json"> ({ items: [{ title, type, state, openinghours }] }), the pistes in
// <mski-core-piststate>, which are left alone. state "1" is running today, "8" getting ready, else not.
//
// In sources.json: { "reader": "micado-liftstate", "page": "https://www.hochkoenig.at/en/winter/ski-area/cable-cars-live.html" }
import { get, hours, lift, minutesNow, unique } from '../lib/page.mjs';

// Micado's lift types, in open-piste's words.
const TYPES = [[/^conveyor|^babylift/, 'magic_carpet'], [/^draglift/, 'surface_lift'], [/^chairlift/, 'chair_lift'],
  [/cablecar/, 'cable_car'], [/ropeway|gondola/, 'gondola'], [/funicular/, 'funicular']];

export function parse(html, now) {
  const lifts = [];
  for (const m of html.matchAll(/<mski-core-liftstate>\s*<template is="component-data">\s*<script type="application\/json">([\s\S]*?)<\/script>/g)) {
    for (const i of JSON.parse(m[1]).items ?? []) {
      const name = (i.title ?? '').trim();
      if (!name) continue;
      const opts = { hours: hours(i.openinghours), type: TYPES.find(([re]) => re.test(i.type ?? ''))?.[1] ?? null, now };
      const state = String(i.state);
      lifts.push(state === '1' ? lift(name, 'open', opts) : { ...lift(name, 'closed', opts), status: state === '8' ? 'scheduled' : 'closed' });
    }
  }
  if (!lifts.length) throw new Error('no <mski-core-liftstate> lift lists on the page');
  return unique(lifts);
}

export default async function read({ page, zone = 'Europe/Vienna' }) {
  return parse(await get(page), minutesNow(zone));
}
