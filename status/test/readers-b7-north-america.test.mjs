// Batch 7 of areas: two new readers for North American resorts Liftie can't read, against replies saved
// on 2026-12-21: Fernie's lift-status JSON (skifernie.com, an RCR site; saved after the lifts had shut)
// and Taos Ski Valley's lifts page (skitaos.com, trimmed to the lifts plus a few venues and trails).
//
//     node --test status/test/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const fixture = name => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
const rcr = await import('../readers/rcr.mjs');
const taos = await import('../readers/taos.mjs');

test('rcr reads Fernie', () => {
  const lifts = rcr.parse(JSON.parse(fixture('rcr-fernie.json')), 11 * 60);
  assert.equal(lifts.length, 10);
  assert.deepEqual(lifts.find(l => l.name === 'Timber Bowl Express Quad'),
    { name: 'Timber Bowl Express Quad', status: 'closed', lift_type: null, opening_time: '09:30', closing_time: '16:30' });
  assert.ok(lifts.some(l => l.name === 'Haul Back T-Bar'));
  assert.equal(new Set(lifts.map(l => l.name)).size, lifts.length, 'each lift once');
});

test('rcr: an open lift reads open in its hours and closed after them', () => {
  const open = { open: '9:30 am', close: '4:30 pm', lifts: { Elk: "<table><tr><td><div class='btn-rcr btn-rcr-green'>Open</div></td><td>ELK QUAD CHAIR</td></tr></table>",
    Bear: "<table><tr><td><div class='btn-rcr btn-rcr-yellow'>Standby</div></td><td>GREAT BEAR EXPRESS QUAD</td></tr></table>" } };
  assert.equal(rcr.parse(open, 11 * 60).find(l => l.name === 'Elk Quad Chair').status, 'open');
  assert.equal(rcr.parse(open, 17 * 60).find(l => l.name === 'Elk Quad Chair').status, 'closed');
  assert.equal(rcr.parse(open, 11 * 60).find(l => l.name === 'Great Bear Express Quad').status, 'on_hold');
});

test('taos reads its lifts and leaves venues and trails out', () => {
  const lifts = taos.parse(fixture('taos.html'), 11 * 60, 'mo');
  assert.equal(lifts.length, 13);
  assert.equal(lifts.filter(l => l.status === 'open').length, 10);
  assert.deepEqual(lifts.find(l => l.name === 'Lift 7A'),
    { name: 'Lift 7A', status: 'open', lift_type: null, opening_time: '09:00', closing_time: '16:00' });
  assert.equal(lifts.find(l => l.name === 'Kachina Peak').status, 'closed');
  assert.ok(lifts.every(l => /^[A-Za-z0-9]/.test(l.name)), 'no venues');
  assert.equal(lifts.filter(l => l.status === 'open').length, 10);
  assert.equal(taos.parse(fixture('taos.html'), 6 * 60, 'mo').filter(l => l.status === 'open').length, 0);
});
