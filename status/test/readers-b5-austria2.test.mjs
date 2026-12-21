// Batch 5's readers (Nassfeld, Bad Kleinkirchheim, Axamer Lizum, Planneralm, Zugspitze & Garmisch-Classic,
// Hochoetz & Kühtai) against pages saved on 2026-12-20 in the evening (trimmed to the part read), so
// "open" there means running today.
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
  ['nassfeld', 'nassfeld.html', 30, 24, { name: 'Millennium-Express Sektion I', status: 'open', lift_type: 'gondola', opening_time: null, closing_time: null }],
  ['webx-feratel-table', 'webx-feratel-table-bkk.html', 23, 23, { name: 'Kaiserburgbahn I', status: 'open', lift_type: null, opening_time: null, closing_time: null }],
  ['axamer-lizum', 'axamer-lizum.html', 9, 6, { name: 'Hoadlbahn I', status: 'open', lift_type: null, opening_time: null, closing_time: null }],
  ['planneralm', 'planneralm.html', 6, 6, { name: 'Plannerjet', status: 'open', lift_type: 'chair_lift', opening_time: null, closing_time: null }],
  ['zugspitze', 'zugspitze.html', 25, 20, { name: 'Kreuzeckbahn', status: 'open', lift_type: 'gondola', opening_time: '08:30', closing_time: '16:30' }],
  ['oetztal', 'oetztal-oetz.html', 27, 26, { name: '8 EUB Acherkogel', status: 'open', lift_type: 'gondola', opening_time: '09:00', closing_time: '16:15' }],
];

for (const [name, file, total, open, sample] of CASES) {
  test(`${name}: ${sample.name}`, async () => {
    const parse = await reader(name);
    const body = fixture(file);
    const lifts = parse(body, ELEVEN);
    assert.equal(lifts.length, total);
    assert.equal(count(lifts, 'open'), open);
    assert.deepEqual(named(lifts, sample.name), sample);
    for (const l of lifts) assert.ok(l.name && !/^(geöffnet|geschlossen|offen|open|closed)$/i.test(l.name), l.name);
    const evening = l => l.closing_time && (l.closing_time < l.opening_time || l.closing_time > '21:00');
    assert.equal(parse(body, NINE_PM).filter(l => l.status === 'open' && !evening(l)).length, 0);
    assert.equal(named(parse(body, 7 * 60), sample.name).status, 'scheduled');
  });
}

test('webx-feratel-table: the piste map number is dropped from the name', async () => {
  const lifts = (await reader('webx-feratel-table'))(fixture('webx-feratel-table-bkk.html'), ELEVEN);
  assert.ok(!lifts.some(l => /^\d/.test(l.name)));
});

test('zugspitze: only the areas asked for', async () => {
  const lifts = (await reader('zugspitze'))(fixture('zugspitze.html'), ELEVEN, ['garmisch-classic']);
  assert.ok(named(lifts, 'Hausbergbahn') && !named(lifts, 'Gletscherbahn'));
});
