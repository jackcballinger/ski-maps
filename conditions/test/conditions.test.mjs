// Conditions: bulletins and a forecast saved on 2026-12-20 (bulletins trimmed to their ratings and regions).
//
//     node --test conditions/test/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCaaml, forArea, dayIn, LEVELS } from '../lib/caaml.mjs';
import { inGeometry, current, regionsOf, providerOf } from '../lib/regions.mjs';
import { areaForecast, forecastUrl } from '../lib/forecast.mjs';
import { areaFile, OPEN_METEO } from '../run.mjs';

const fixture = name => JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8'));
const areas = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'areas.json'), 'utf8'));
const services = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'services.json'), 'utf8'));
const NIGHT_BEFORE = new Date('2026-12-20T21:00:00Z');

test('the EAWS levels', () => {
  assert.deepEqual(LEVELS, { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 });
});

test('Vorarlberg: a level split by height', () => {
  const r = parseCaaml(fixture('AT-08_en_CAAMLv6.json'));
  assert.equal(r['AT-08-06'].level, 3);
  assert.equal(r['AT-08-06'].name, 'Silvretta West');
  assert.deepEqual(r['AT-08-06'].ratings, [{ level: 2, above: null, below: 2200, period: null }, { level: 3, above: 2200, below: null, period: null }]);
  assert.equal(r['AT-08-06'].until, '2026-12-21T16:00:00Z');
});

test('SLF: one region per bulletin and the day it is for', () => {
  const r = parseCaaml(fixture('CH_en_CAAMLv6.json'));
  assert.equal(r['CH-4222'].name, 'Zermatt');
  assert.equal(r['CH-4222'].level, 3);
  const z = forArea(r, ['CH-4222', 'CH-4224'], NIGHT_BEFORE);
  assert.equal(z.level, 3);
  assert.equal(z.date, '2026-12-21');
  assert.deepEqual(z.missing, []);
});

test('Valle d\'Aosta: the highest of the regions, and the worst one\'s split', () => {
  const r = parseCaaml(fixture('IT-23_en_CAAMLv6.json'));
  const a = forArea(r, ['IT-23-AO-20', 'IT-23-AO-24'], NIGHT_BEFORE);
  assert.equal(a.level, 2);
  assert.deepEqual(a.ratings.map(x => x.level).sort(), [1, 2]);
  assert.equal(a.date, '2026-12-21');
});

test('no level is ever made up', () => {
  const doc = { bulletins: [
    { validTime: { startTime: '2026-12-20T16:00:00Z', endTime: '2026-12-21T16:00:00Z' }, regions: [{ regionID: 'X-01' }], dangerRatings: [{ mainValue: 'no_rating' }] },
    { validTime: { startTime: '2026-12-20T16:00:00Z', endTime: '2026-12-21T16:00:00Z' }, regions: [{ regionID: 'X-02' }], dangerRatings: [{ mainValue: 'no_snow' }] },
    { regions: [{ regionID: 'X-03' }], dangerRatings: [{ mainValue: 'high' }] },
    { validTime: { startTime: '2026-12-20T16:00:00Z', endTime: '2026-12-21T16:00:00Z' }, regions: [{ regionID: 'X-04' }],
      dangerRatings: [{ mainValue: 'moderate', validTimePeriod: 'earlier' }, { mainValue: 'considerable', validTimePeriod: 'later' }] },
  ] };
  const r = parseCaaml(doc);
  assert.deepEqual(Object.keys(r), ['X-04']);
  assert.equal(r['X-04'].level, 3);
  assert.deepEqual(r['X-04'].ratings.map(x => x.period), ['am', 'pm']);
  assert.equal(forArea(r, ['X-01', 'X-02', 'X-03'], NIGHT_BEFORE), null);
  // Run out: nothing.
  assert.equal(forArea(r, ['X-04'], new Date('2026-12-21T16:00:01Z')), null);
  assert.deepEqual(forArea(r, ['X-04', 'X-01'], NIGHT_BEFORE).missing, ['X-01']);
  assert.deepEqual(parseCaaml(null), {});
  assert.deepEqual(parseCaaml({ nonsense: true }), {});
});

test('the bulletin day is the day its validity ends, in Central European time', () => {
  assert.equal(dayIn('2026-12-21T16:00:00Z', 'Europe/Vienna', -1), '2026-12-21');
  assert.equal(dayIn('2026-12-21T23:00:00Z', 'Europe/Vienna', -1), '2026-12-21');
});

test('point in polygon, with a hole', () => {
  const square = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] };
  assert.equal(inGeometry([1, 1], square), true);
  assert.equal(inGeometry([5, 5], square), false);
  assert.equal(inGeometry([11, 5], square), false);
  assert.equal(inGeometry([5, 5], { type: 'MultiPolygon', coordinates: [square.coordinates, [[[4.5, 4.5], [5.5, 4.5], [5.5, 5.5], [4.5, 5.5], [4.5, 4.5]]]] }), true);
});

test('regions in force and region lookup', () => {
  const f = (id, start, end, x) => ({ properties: { id, start_date: start, end_date: end }, geometry: { type: 'Polygon', coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] } });
  const all = [f('A-01', '2020-10-01', '2022-10-01', 0), f('A-02', '2022-10-01', null, 0), f('A-03', '2022-10-01', null, 1)];
  const now = current(all, '2026-12-20');
  assert.deepEqual(now.map(x => x.properties.id), ['A-02', 'A-03']);
  // [lat, lon]
  assert.deepEqual(regionsOf([[0.5, 0.5], [0.5, 1.5], [0.2, 1.7], [5, 5]], now), { regions: ['A-02', 'A-03'], outside: 1 });
});

test('which service a region belongs to', () => {
  const ps = Object.keys(services).filter(k => !k.startsWith('_')).concat(['FR', 'AD']);
  assert.equal(providerOf('IT-32-BZ-18-02', ps), 'IT-32-BZ');
  assert.equal(providerOf('AT-07-17-02', ps), 'AT-07');
  assert.equal(providerOf('CH-4222', ps), 'CH');
  assert.equal(providerOf('FR-01', ps), 'FR');
  assert.equal(providerOf('DE-BY-12', ps), 'DE-BY');
  assert.equal(providerOf('XX-01', ps), null);
});

test('areas map to their warning regions', () => {
  const svc = a => [...new Set(areas[a].regions.map(r => providerOf(r, ['AT-05', 'AT-06', 'AT-07', 'AT-08', 'CH', 'DE-BY', 'FR', 'AD', 'IT-21', 'IT-23', 'IT-32-BZ', 'IT-32-TN', 'IT-34'])))].sort();
  assert.deepEqual(svc('ski-arlberg'), ['AT-07', 'AT-08']);
  assert.deepEqual(svc('zermatt-cervinia'), ['CH', 'IT-23']);
  assert.deepEqual(svc('sella-ronda'), ['IT-32-BZ', 'IT-32-TN', 'IT-34']);
  assert.deepEqual(svc('oberstdorf-kleinwalsertal'), ['AT-08', 'DE-BY']);
  assert.deepEqual(svc('schladming-dachstein'), ['AT-05', 'AT-06']);
  assert.deepEqual(svc('chamonix'), ['FR']);
  assert.deepEqual(svc('portes-du-soleil'), ['CH', 'FR']);
  assert.ok(areas['zermatt-cervinia'].regions.includes('CH-4222'));
  for (const a of ['whistler-blackcomb', 'park-city-deer-valley', 'aspen-snowmass', 'big-sky', 'alta-snowbird']) assert.deepEqual(areas[a].regions, []);
  for (const [id, a] of Object.entries(areas)) if (!id.startsWith('_')) assert.ok(a.top.ele > a.bottom.ele, id);
});

test('an area file: covered, partly covered, not covered', () => {
  const rated = { CH: parseCaaml(fixture('CH_en_CAAMLv6.json')), 'IT-23': parseCaaml(fixture('IT-23_en_CAAMLv6.json')) };
  const z = areaFile('zermatt-cervinia', areas['zermatt-cervinia'], services, rated, null, NIGHT_BEFORE);
  assert.equal(z.avalanche.complete, true);
  assert.deepEqual(z.avalanche.reports.map(r => [r.provider, r.level]), [['CH', 3], ['IT-23', 2]]);
  assert.equal(z.avalanche.reports[1].link, 'https://bollettini-en.aineva.it/bulletin/2026-12-21');
  assert.match(z.avalanche.reports[0].credit, /WSL Institute for Snow and Avalanche Research SLF/);
  assert.equal(z.forecast, null);

  // The Italian bulletin couldn't be had: that side is uncovered, never guessed.
  const half = areaFile('zermatt-cervinia', areas['zermatt-cervinia'], services, { CH: rated.CH }, null, NIGHT_BEFORE);
  assert.equal(half.avalanche.complete, false);
  assert.deepEqual(half.avalanche.uncovered.map(u => u.service), ['IT-23', 'IT-23']);

  const pds = areaFile('portes-du-soleil', areas['portes-du-soleil'], services, rated, null, NIGHT_BEFORE);
  assert.equal(pds.avalanche.complete, false);
  assert.ok(pds.avalanche.uncovered.some(u => u.service === 'FR'));

  const cham = areaFile('chamonix', areas.chamonix, services, rated, null, NIGHT_BEFORE);
  assert.deepEqual(cham.avalanche.reports, []);
  assert.equal(cham.avalanche.complete, false);

  assert.equal(areaFile('big-sky', areas['big-sky'], services, rated, null, NIGHT_BEFORE).avalanche, null);
});

test('the forecast for an area\'s top and bottom', () => {
  const [top, bottom] = fixture('open-meteo.json');
  const f = areaForecast(top, bottom, { top: 3872, bottom: 1559 });
  assert.equal(f.days.length, 3);
  assert.equal(f.days[0].date, '2026-12-20');
  assert.match(f.sunrise, /^0[78]:\d\d$/);
  assert.match(f.sunset, /^1[67]:\d\d$/);
  for (const d of f.days) {
    assert.ok(d.top.max <= d.bottom.max, 'colder at the top');
    assert.equal(typeof d.snow_top_cm, 'number');
    assert.equal(d.freezing_m % 50, 0);
    assert.equal(typeof d.top.wind_kmh, 'number');
  }
  assert.equal(areaForecast({}, bottom, { top: 1, bottom: 0 }), null);
  const file = areaFile('zermatt-cervinia', areas['zermatt-cervinia'], services, {}, f, NIGHT_BEFORE);
  assert.deepEqual(file.forecast.credit, OPEN_METEO);
  assert.equal(OPEN_METEO.text, 'Weather data by Open-Meteo.com');
});

test('one forecast request for many points', () => {
  const u = new URL(forecastUrl([{ lat: 45.9, lon: 7.7, ele: 3872 }, { lat: 46.02, lon: 7.75, ele: 1559 }]));
  assert.equal(u.host, 'api.open-meteo.com');
  assert.equal(u.searchParams.get('latitude'), '45.9000,46.0200');
  assert.equal(u.searchParams.get('elevation'), '3872,1559');
  assert.equal(u.searchParams.get('forecast_days'), '3');
  assert.equal(u.searchParams.get('timezone'), 'auto');
  assert.ok(!u.searchParams.has('apikey'));
});
