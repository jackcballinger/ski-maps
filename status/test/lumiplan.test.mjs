// The Lumiplan bulletin reader against Courchevel's page saved on 2026-12-21 at 15:02 French time
// (trimmed to its first 30 lifts and pistes).
//
//     node --test status/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, updated } from '../readers/lumiplan.mjs';

const html = readFileSync(join(import.meta.dirname, 'fixtures', 'lumiplan-courchevel.html'), 'utf8');

test('lumiplan: lifts and pistes with their state, hours and type', () => {
  const r = parse(html);
  assert.equal(r.lifts.length, 9);
  assert.equal(r.pistes.length, 21);
  assert.deepEqual(r.lifts[0], { name: 'Saulire', lift_type: 'cable_car', status: 'open', opening_time: '09:10', closing_time: '16:30' });
  assert.deepEqual(r.lifts[2], { name: 'Marmottes', lift_type: 'detachable_chairlift', status: 'open', opening_time: '09:30', closing_time: '16:25' });
  assert.deepEqual(r.pistes.find(p => p.name === 'Creux'), { name: 'Creux', difficulty: 'blue', activity_type: 'downhill', status: 'open', opening_time: '09:10', closing_time: '16:45', grooming: 'unknown' });
  assert.equal([...r.lifts, ...r.pistes].filter(x => x.status === 'closed').length, 3);
});

test('lumiplan: the bulletin time, French time to UTC, winter and summer', () => {
  assert.equal(parse(html).updated, '2026-12-21T14:02:00.000Z');
  assert.equal(updated('<span>Mis à jour le 15/07/2027 à 09:30</span>'), '2027-07-15T07:30:00.000Z');
  assert.equal(updated('nothing here'), null);
});
