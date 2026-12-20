// Batch 5's readers for Italy and eastern Europe, against pages saved from the resorts' sites on
// 2026-12-20 in the evening (trimmed to the part read), so "open" there means running today.
//
//     node --test status/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const fixture = name => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
const reader = async name => (await import(`../readers/${name}.mjs`)).parse;
const count = (lifts, status) => lifts.filter(l => l.status === status).length;
const named = (lifts, name) => lifts.find(l => l.name === name);
const ELEVEN = 11 * 60, NINE_PM = 21 * 60;

// [reader, fixture, lifts, open at 11:00, a lift that must be there, as it should read at 11:00]
const CASES = [
  ['pontedilegno-tonale', 'pontedilegno-tonale.html', 29, 24, { name: 'Valbiolo', status: 'open', lift_type: null, opening_time: null, closing_time: null }],
  ['cdh-viewer', 'cdh-viewer-pila.html', 15, 11, { name: 'Couis - Platta de Grevon', status: 'open', lift_type: 'gondola', opening_time: null, closing_time: null }],
  ['skiarea-valchiavenna', 'skiarea-valchiavenna.html', 13, 8, { name: 'Cima Sole', status: 'open', lift_type: null, opening_time: null, closing_time: null }],
  ['carezza', 'carezza.html', 13, 11, { name: 'Tires', status: 'open', lift_type: 'cable_car', opening_time: '08:15', closing_time: '16:45' }],
  ['prato-nevoso', 'prato-nevoso.html', 12, 3, { name: 'Caudano', status: 'open', lift_type: 'chair_lift', opening_time: null, closing_time: null }],
  ['tmr-data-cube', 'tmr-data-cube-jasna.html', 21, 11, { name: 'Grand - Brhliská', status: 'open', lift_type: 'gondola', opening_time: null, closing_time: null }],
  ['banskoski', 'banskoski.html', 14, 10, { name: 'Cabin', status: 'open', lift_type: 'gondola', opening_time: null, closing_time: null }],
  ['skijalista-srbije', 'skijalista-srbije-kopaonik.html', 24, 7, { name: 'Karaman greben', status: 'open', lift_type: 'chair_lift', opening_time: '09:00', closing_time: '15:30' }],
];

for (const [name, file, total, open, sample] of CASES) {
  test(`${name}: ${sample.name}`, async () => {
    const parse = await reader(name);
    const body = fixture(file);
    const lifts = parse(body, ELEVEN);
    assert.equal(lifts.length, total);
    assert.equal(count(lifts, 'open'), open);
    assert.deepEqual(named(lifts, sample.name), sample);
    for (const l of lifts) assert.ok(l.name && !/^(nome|name|impianto|stato|status)$/i.test(l.name), l.name);
    // Late in the evening a lift open today is shut for the day.
    assert.equal(parse(body, NINE_PM).filter(l => l.status === 'open').length, 0);
    // Before its hours, it's still to open.
    assert.equal(named(parse(body, 7 * 60), sample.name).status, 'scheduled');
  });
}

test('cdh-viewer: the number before a name is dropped', async () => {
  const lifts = (await reader('cdh-viewer'))(fixture('cdh-viewer-pila.html'), ELEVEN);
  assert.ok(named(lifts, 'Aosta - Pila'));
  assert.ok(!lifts.some(l => /^\d/.test(l.name)));
});

test('skiarea-valchiavenna: "closed for the season" is not part of the name', async () => {
  const lifts = (await reader('skiarea-valchiavenna'))(fixture('skiarea-valchiavenna.html'), ELEVEN);
  assert.deepEqual(named(lifts, 'Groppera')?.status, 'closed');
});

test('carezza: slopes are not taken for lifts', async () => {
  const lifts = (await reader('carezza'))(fixture('carezza.html'), ELEVEN);
  assert.equal(named(lifts, 'Variante Paolina'), undefined);
});

test('prato-nevoso: slopes are not taken for lifts', async () => {
  const lifts = (await reader('prato-nevoso'))(fixture('prato-nevoso.html'), ELEVEN);
  assert.equal(named(lifts, 'Genzianella'), undefined);
});

test('tmr-data-cube: the chairlift and the drag lift of the same name are both kept', async () => {
  const lifts = (await reader('tmr-data-cube'))(fixture('tmr-data-cube-jasna.html'), ELEVEN);
  const both = lifts.filter(l => l.name === 'Koliesko - Luková').map(l => [l.lift_type, l.status]);
  assert.deepEqual(both, [['chair_lift', 'open'], ['surface_lift', 'closed']]);
});

test('banskoski: slopes are not taken for lifts', async () => {
  const lifts = (await reader('banskoski'))(fixture('banskoski.html'), ELEVEN);
  assert.equal(named(lifts, 'Tomba'), undefined);
});

test('skijalista-srbije: the bobsleigh, tubing and children\'s park are not lifts, and slopes are not either', async () => {
  const lifts = (await reader('skijalista-srbije'))(fixture('skijalista-srbije-kopaonik.html'), ELEVEN);
  for (const n of ['Bob na šinama', 'Tjubing', 'Dečji park', 'Zipline', 'Snow park']) assert.equal(named(lifts, n), undefined, n);
  assert.equal(lifts.filter(l => l.name === 'Gvozdac').length, 1);
});
