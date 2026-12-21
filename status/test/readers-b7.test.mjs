// The Intermaps, Open Data Hub and Lumiplan-map readers against small answers shaped like the real ones
// (seen on 2026-12-21).
//
//     node --test status/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse as intermaps } from '../readers/intermaps.mjs';
import { parse as opendatahub } from '../readers/opendatahub.mjs';
import { parse as lumiplay } from '../readers/lumiplay.mjs';

const ELEVEN = 11 * 60;

test('intermaps: live state, the lift number dropped, kind from the subtitle', () => {
  const lifts = intermaps({ lifts: [
    { popup: { title: '106 Korer', status: 'open', subtitle: 'Mono-cable gondola' }, status: 'open' },
    { popup: { title: 'Gletscherbus 1', status: 'closed', subtitle: '8-person chairlift' }, status: 'closed' },
    { popup: { title: 'Baby', status: 'unknown', subtitle: 'Ski lift' }, status: 'unknown' },
  ] }, ELEVEN);
  assert.deepEqual(lifts.map(l => [l.name, l.status, l.lift_type]), [['Korer', 'open', 'gondola'], ['Gletscherbus 1', 'closed', 'chair_lift']]);
});

test('opendatahub: the lifts whose valley station is in the box, under each of their names', () => {
  const doc = { Items: [
    { 'Detail.de.Title': '5 Torri', 'Detail.it.Title': '5 Torri', IsOpen: true, 'GpsPoints.valleystationpoint': { Latitude: 46.52, Longitude: 12.05 } },
    { 'Detail.de.Title': 'Socrepes', 'Detail.it.Title': 'Socrepes Baby', IsOpen: false, 'GpsPoints.position': { Latitude: 46.53, Longitude: 12.12 } },
    { 'Detail.de.Title': 'Far away', IsOpen: true, 'GpsPoints.valleystationpoint': { Latitude: 47.5, Longitude: 11.0 } },
  ] };
  const lifts = opendatahub(doc, [11.9685, 46.4587, 12.4218, 46.5932], ELEVEN);
  assert.deepEqual(lifts.map(l => [l.name, l.status]), [['5 Torri', 'open'], ['Socrepes', 'closed'], ['Socrepes Baby', 'closed']]);
});

test('lumiplay: only the resort\'s own lifts and pistes, by open-piste\'s names, with live state and hours', () => {
  const statics = { items: [
    { data: { id: 1, name: 'TSD Bouquetins', type: 'LIFT', liftType: 'DETACHABLE_CHAIRLIFT', openingTimesTheoretic: [{ beginTime: '09:00', endTime: '16:30' }] } },
    { data: { id: 2, name: 'Someone else\'s lift', type: 'LIFT', liftType: 'GONDOLA' } },
    { data: { id: 3, name: 'Edelweiss', type: 'TRAIL', trailType: 'DOWNHILL_SKIING', trailLevel: 'BLUE' } },
  ] };
  const dynamic = { items: [{ id: 1, openingStatus: 'OPEN' }, { id: 2, openingStatus: 'OPEN' }, { id: 3, openingStatus: 'CLOSED', groomingStatus: 'GROOMED' }] };
  const resort = { lifts: [{ name: 'TSD BOUQUETINS' }], pistes: [{ name: 'Edelweiss' }] };
  assert.deepEqual(lumiplay(statics, dynamic, resort), {
    lifts: [{ name: 'TSD Bouquetins', lift_type: 'detachable_chairlift', status: 'open', opening_time: '09:00', closing_time: '16:30' }],
    pistes: [{ name: 'Edelweiss', difficulty: 'blue', activity_type: 'downhill', status: 'closed', opening_time: null, closing_time: null, grooming: 'groomed' }],
  });
});
