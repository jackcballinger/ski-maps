// Batch 5 readers (Obertauern, Hochkönig, Ski Juwel, St. Johann in Tirol, Wildkogel, Kaunertal) against
// pages saved from the resorts' sites on 2026-12-20 in the evening (trimmed to the part read), so
// "open" there means running today.
//
//     node --test status/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const fixture = name => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
const json = name => JSON.parse(fixture(name));
const reader = async name => (await import(`../readers/${name}.mjs`)).parse;
const count = (lifts, status) => lifts.filter(l => l.status === status).length;
const named = (lifts, name) => lifts.find(l => l.name === name);
const ELEVEN = 11 * 60, NINE_PM = 21 * 60;

// [reader, fixture, lifts, open at 11:00, a lift that must be there, as it should read at 11:00]
const CASES = [
  ['obertauern', fixture('obertauern.html'), 26, 25, { name: 'Zehnerkar', status: 'open', lift_type: 'EUB (Einseil-Umlauf-Bahn)', opening_time: '09:00', closing_time: '16:00' }],
  ['micado-liftstate', fixture('micado-liftstate-hochkoenig.html'), 36, 34, { name: 'Gabühelbahn', status: 'open', lift_type: 'gondola', opening_time: '09:00', closing_time: '16:00' }],
  ['skijuwel', fixture('skijuwel.html'), 40, 38, { name: 'Arenalift', status: 'open', lift_type: 'surface_lift', opening_time: null, closing_time: null }],
  ['micado', json('micado-stjohann.json'), 14, 14, { name: '6 EUB Harschbichl I', status: 'open', lift_type: 'gondola', opening_time: null, closing_time: null }],
  ['micado-facilities', fixture('micado-facilities-wildkogel.html'), 20, 15, { name: 'Smaragdbahn I', status: 'open', lift_type: 'gondola', opening_time: null, closing_time: null }],
  ['kaunertal', fixture('kaunertal.html'), 10, 9, { name: 'Karlesjochbahn', status: 'open', lift_type: 'gondola', opening_time: '09:00', closing_time: '16:00' }],
];

for (const [name, body, total, open, sample] of CASES) {
  test(`${name}: ${sample.name}`, async () => {
    const parse = await reader(name);
    const lifts = parse(body, ELEVEN);
    assert.equal(lifts.length, total);
    assert.equal(count(lifts, 'open'), open);
    assert.deepEqual(named(lifts, sample.name), sample);
    for (const l of lifts) assert.ok(l.name && !/^(name|status|liftname)$/i.test(l.name), l.name);
    // Late in the evening every lift is shut for the day.
    assert.equal(count(parse(body, NINE_PM), 'open'), 0);
    // Before its hours, it's still to open.
    assert.equal(named(parse(body, 7 * 60), sample.name).status, 'scheduled');
  });
}

test('obertauern: only the "Lifte" table, not the rides down, connections or night skiing', async () => {
  const lifts = (await reader('obertauern'))(fixture('obertauern.html'), ELEVEN);
  assert.equal(named(lifts, 'Zehnerkar Talfahrt'), undefined);
  assert.equal(named(lifts, 'Gamsleiten 2').status, 'closed');
});

test('micado-liftstate: a lift getting ready stays "scheduled", and no pistes are taken', async () => {
  const lifts = (await reader('micado-liftstate'))(fixture('micado-liftstate-hochkoenig.html'), ELEVEN);
  assert.equal(count(lifts, 'scheduled'), 1);
  assert.ok(!lifts.some(l => /abfahrt/i.test(l.name)));
});

test('micado-facilities: pistes are left out', async () => {
  const lifts = (await reader('micado-facilities'))(fixture('micado-facilities-wildkogel.html'), ELEVEN);
  assert.ok(!lifts.some(l => / - |Skiweg/.test(l.name)), lifts.map(l => l.name).join());
});

test('kaunertal: the village lift keeps its own afternoon hours', async () => {
  const lifts = (await reader('kaunertal'))(fixture('kaunertal.html'), ELEVEN);
  assert.deepEqual(named(lifts, 'Dorflift in Feichten'), { name: 'Dorflift in Feichten', status: 'scheduled', lift_type: 'surface_lift', opening_time: '13:00', closing_time: '16:00' });
});
