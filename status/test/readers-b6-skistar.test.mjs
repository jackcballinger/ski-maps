// Batch 6 of areas: SkiStar's Sälen and Hemsedal through the existing skistar reader, against pages saved
// from skistar.com on 2026-12-21 in the morning, Europe's time, trimmed to the lifts.
//
//     node --test status/test/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const fixture = name => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
const { parse } = await import('../readers/skistar.mjs');
const ELEVEN = 11 * 60;

// [fixture, lifts, open at 11:00, a lift that must be there, as it should read at 11:00]
const CASES = [
  // Sälen: one of the four areas' SimpleView pages (Lindvallen); the others are the same markup.
  ['skistar-salen-lindvallen.html', 43, 32, { name: 'Söderåsen Express', status: 'open', lift_type: null, opening_time: '09:00', closing_time: '15:30' }],
  // Hemsedal: the destination's own weather-and-slopes page, which lists every lift itself.
  ['skistar-hemsedal.html', 22, 16, { name: 'Lodge Express', status: 'open', lift_type: null, opening_time: '09:00', closing_time: '19:00' }],
];

for (const [file, total, open, sample] of CASES) {
  test(`skistar reads ${file}`, () => {
    const lifts = parse(fixture(file), ELEVEN);
    assert.equal(lifts.length, total);
    assert.equal(lifts.filter(l => l.status === 'open').length, open);
    assert.deepEqual(lifts.find(l => l.name === sample.name), sample);
    assert.equal(new Set(lifts.map(l => l.name)).size, lifts.length, 'each lift once');
  });
}

test('skistar: nothing open before the lifts open', () => {
  const lifts = parse(fixture('skistar-hemsedal.html'), 6 * 60);
  assert.equal(lifts.filter(l => l.status === 'open').length, 0);
});
