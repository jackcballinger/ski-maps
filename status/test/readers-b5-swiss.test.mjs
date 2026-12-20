// The infosnow reader (Crans-Montana, Adelboden, Lenk, Villars and more) against reports saved from
// infosnow.ch late on 2026-12-20 (trimmed to the lifts): by then some resorts had set their lifts to
// "in preparation" for the next day and others still showed the day's "open".
//
//     node --test status/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '../readers/infosnow.mjs';

const fixture = name => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
const count = (lifts, status) => lifts.filter(l => l.status === status).length;
const named = (lifts, name) => lifts.find(l => l.name === name);
const SEVEN = 7 * 60, ELEVEN = 11 * 60, NINE_PM = 21 * 60;

// [fixture, lifts, open at 11:00, to open (in preparation) at 11:00, a lift as it should read at 11:00]
const CASES = [
  ['infosnow-adelboden.html', 12, 11, 0, { name: 'Geils - Hahnenmoos', status: 'open', lift_type: 'cable_car', opening_time: '08:30', closing_time: '16:30' }],
  ['infosnow-lenk.html', 18, 15, 0, { name: 'Lenk - Stoss', status: 'open', lift_type: 'cable_car', opening_time: null, closing_time: null }],
  ['infosnow-villars.html', 16, 16, 0, { name: 'Grand Chamossaire', status: 'open', lift_type: 'chair_lift', opening_time: '08:30', closing_time: '16:30' }],
  ['infosnow-crans-montana.html', 24, 0, 17, { name: 'Bellalui', status: 'scheduled', lift_type: 'chair_lift', opening_time: '08:30', closing_time: '16:30' }],
];

for (const [file, total, open, toOpen, sample] of CASES) {
  test(`infosnow: ${file}`, () => {
    const body = fixture(file);
    const lifts = parse(body, ELEVEN);
    assert.equal(lifts.length, total);
    assert.equal(count(lifts, 'open'), open);
    assert.equal(count(lifts, 'scheduled'), toOpen);
    assert.deepEqual(named(lifts, sample.name), sample);
    for (const l of lifts) {
      // The lift's letter goes, and its name is read out of the HTML (no "&bull;", "&eacute;").
      assert.ok(l.name && !/&[a-z]+;|•/i.test(l.name), l.name);
    }
    // In the evening nothing is open, or still to open.
    assert.equal(parse(body, NINE_PM).filter(l => l.status !== 'closed').length, 0);
    // Before the lifts' hours, a lift open today is still to open.
    if (sample.status === 'open') assert.equal(named(parse(body, SEVEN), sample.name).status, 'scheduled');
  });
}

test('infosnow: accents and the lift letter', () => {
  const lifts = parse(fixture('infosnow-crans-montana.html'), ELEVEN);
  assert.ok(named(lifts, "Crans-Merbé-Cry d'Er"));
  assert.ok(named(lifts, 'Toula Inférieur'));
});

test('infosnow: things listed with the lifts that are not lifts are left out', () => {
  assert.ok(!named(parse(fixture('infosnow-villars.html'), ELEVEN), "Balanc'Air"));
});

test('infosnow: a report with no lifts box reads as no lifts', () => {
  assert.deepEqual(parse("sb[sb.length]='<div class=\"isBox\"></div>';", ELEVEN), []);
});
