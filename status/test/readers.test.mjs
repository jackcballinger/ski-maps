// The readers against pages saved from the resorts' sites on 2026-12-20 (trimmed to the part read).
//
//     node --test status/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hours, lift, text, unique } from '../lib/page.mjs';

const fixture = name => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
const json = name => JSON.parse(fixture(name));
const reader = async name => (await import(`../readers/${name}.mjs`)).parse;
const count = (lifts, status) => lifts.filter(l => l.status === status).length;
const named = (lifts, name) => lifts.find(l => l.name === name);
const ELEVEN = 11 * 60, NINE_PM = 21 * 60;

// [reader, fixture, lifts, open at 11:00, a lift that must be there, as it should read at 11:00]
const CASES = [
  ['micado', json('micado-kitzski.json'), 59, 53, { name: 'Hahnenkammbahn', status: 'open', lift_type: 'gondola', opening_time: '08:30', closing_time: '16:00' }],
  ['micado', json('micado-damuels-mellau.json'), 20, 17, { name: 'Ragaz', status: 'closed', lift_type: 'chair_lift', opening_time: null, closing_time: null }],
  ['davos', json('davos.json'), 53, 47, { name: 'Davos – Höhenweg', status: 'open', lift_type: 'funicular', opening_time: '08:15', closing_time: '16:00' }],
  ['serfaus-fiss-ladis', fixture('serfaus-fiss-ladis.html'), 38, 38, { name: 'Sunliner', status: 'open', lift_type: 'Cable car', opening_time: '08:45', closing_time: '16:20' }],
  ['saalbach', fixture('saalbach.html'), 70, 68, { name: 'Schattberg X-press I', status: 'open', lift_type: null, opening_time: null, closing_time: null }],
  ['snow-space', fixture('snow-space.html'), 75, 68, { name: 'Gamskogelbahn II', status: 'closed', lift_type: null, opening_time: null, closing_time: null }],
  ['planai', fixture('planai.html'), 14, 14, { name: 'Planaibahn I', status: 'open', lift_type: null, opening_time: null, closing_time: null }],
  ['silvretta-montafon', fixture('silvretta-montafon.html'), 36, 31, { name: 'Zamang Bahn', status: 'open', lift_type: null, opening_time: null, closing_time: null }],
  ['arosa-lenzerheide', fixture('arosa-lenzerheide.html'), 43, 38, { name: 'Weisshorn 1. Sektion', status: 'open', lift_type: null, opening_time: '08:20', closing_time: '16:20' }],
  ['ok-bergbahnen', fixture('ok-bergbahnen.html'), 46, 34, { name: 'Fellhornbahn I', status: 'closed', lift_type: null, opening_time: null, closing_time: null }],
  ['zermatt', JSON.parse(fixture('zermatt-tab.json')).html, 11, 0, { name: 'Sunnegga - Blauherd', status: 'closed', lift_type: null, opening_time: '08:40', closing_time: '15:50' }],
  // Saved on 2026-12-20 in the evening, so "open" there means running today.
  ['ischgl', fixture('ischgl.html'), 46, 43, { name: 'Silvrettabahn', status: 'open', lift_type: null, opening_time: '08:30', closing_time: '16:00' }],
  ['oetztal', fixture('oetztal-soelden.html'), 31, 28, { name: 'Giggijoch', status: 'open', lift_type: 'gondola', opening_time: '08:00', closing_time: '16:00' }],
  ['oetztal', fixture('oetztal-obergurgl.html'), 25, 8, { name: 'Hohe Mut Bahn I', status: 'open', lift_type: 'gondola', opening_time: '09:00', closing_time: '16:00' }],
  ['webx-feratel', fixture('webx-feratel-stubai.html'), 23, 12, { name: 'Gamsgarten I', status: 'open', lift_type: null, opening_time: null, closing_time: null }],
  ['gastein', fixture('gastein.html'), 38, 32, { name: 'Schlossalmbahn I', status: 'open', lift_type: null, opening_time: '08:30', closing_time: '15:30' }],
  ['schmitten', fixture('schmitten.html'), 27, 25, { name: 'Schmittenhöhebahn', status: 'open', lift_type: 'Tragseilbahn, Pendelbahn', opening_time: '08:30', closing_time: '17:00' }],
  ['kitzsteinhorn', fixture('kitzsteinhorn.html'), 21, 21, { name: 'Gletscherjet 1', status: 'open', lift_type: 'ZUB (Zweiseil-Umlaufbahn)', opening_time: '08:15', closing_time: '16:45' }],
  ['saas-fee', fixture('saas-fee.html'), 39, 28, { name: 'Alpin Express I', status: 'open', lift_type: 'aerial tramway', opening_time: null, closing_time: null }],
  ['mountains-ch', fixture('mountains-ch.html'), 24, 22, { name: 'Corviglia – Piz Nair', status: 'open', lift_type: null, opening_time: '08:45', closing_time: '16:30' }],
  ['corvatsch-diavolezza', fixture('corvatsch-diavolezza.html'), 18, 11, { name: 'Surlej-Murtèl', status: 'open', lift_type: 'LSB', opening_time: null, closing_time: null }],
  ['engelberg', fixture('engelberg.html'), 37, 30, { name: 'Jochstock Xpress', status: 'open', lift_type: 'chair_lift', opening_time: null, closing_time: null }],
  ['livigno', fixture('livigno.html'), 32, 26, { name: 'Federia (14)', status: 'open', lift_type: 'chair_lift', opening_time: null, closing_time: null }],
  ['jungfrau', json('jungfrau.json'), 62, 51, { name: 'Eigernordwand', status: 'open', lift_type: 'chair_lift', opening_time: '08:30', closing_time: '16:00' }],
];

for (const [name, body, total, open, sample] of CASES) {
  test(`${name}: ${sample.name}`, async () => {
    const parse = await reader(name);
    const lifts = parse(body, ELEVEN);
    assert.equal(lifts.length, total);
    assert.equal(count(lifts, 'open'), open);
    assert.deepEqual(named(lifts, sample.name), sample);
    // No piste, restaurant or heading taken for a lift.
    for (const l of lifts) assert.ok(l.name && !/^(lift name|status)$/i.test(l.name), l.name);
    // Late in the evening a lift open today is shut for the day, unless it runs past midnight or into the
    // night (Sölden's village shuttle to 22:00, the Muottas Muragl funicular to 23:00).
    const evening = l => l.closing_time && (l.closing_time < l.opening_time || l.closing_time > '21:00');
    assert.equal(parse(body, NINE_PM).filter(l => l.status === 'open' && !evening(l)).length, 0);
    // Before its hours, it's still to open.
    if (sample.status === 'open') assert.equal(named(parse(body, 7 * 60), sample.name).status, 'scheduled');
  });
}

test('davos: the funicular to the Schatzalp, running past midnight, is open in the evening', async () => {
  const lifts = (await reader('davos'))(json('davos.json'), NINE_PM);
  assert.equal(named(lifts, 'Davos Platz - Schatzalp').status, 'open');
});

test('hours in the forms the sites give them', () => {
  assert.deepEqual(hours('08:30 - 16:00'), ['08:30', '16:00']);
  assert.deepEqual(hours('Operating Hours: 08:20-16:20'), ['08:20', '16:20']);
  assert.deepEqual(hours(' 8.45am - 4.20pm '), ['08:45', '16:20']);
  assert.deepEqual(hours('12.00pm - 12.30am'), ['12:00', '00:30']);
  assert.equal(hours(''), null);
  assert.equal(hours(undefined), null);
});

test('open today becomes open now', () => {
  const at = now => lift('X', 'open', { hours: ['08:30', '16:00'], now }).status;
  assert.equal(at(8 * 60), 'scheduled');
  assert.equal(at(12 * 60), 'open');
  assert.equal(at(16 * 60), 'closed');
  // No hours: a usual skiing day, 08:30 to 16:30.
  assert.equal(lift('X', 'open', { now: 16 * 60 + 15 }).status, 'open');
  assert.equal(lift('X', 'open', { now: 16 * 60 + 30 }).status, 'closed');
  // Closed stays closed whatever the time.
  assert.equal(lift('X', 'closed', { hours: ['08:30', '16:00'], now: 12 * 60 }).status, 'closed');
  // Past midnight: 07:00 to 01:00.
  const late = now => lift('X', 'open', { hours: ['07:00', '01:00'], now }).status;
  assert.equal(late(23 * 60), 'open');
  assert.equal(late(30), 'open');
  assert.equal(late(3 * 60), 'closed');
});

test('names as the map gives them', async () => {
  const davos = (await reader('davos'))(json('davos.json'), ELEVEN).map(l => l.name);
  for (const n of ['Totalp', 'Klosters – Gotschnaboden', 'Glatteggen', 'Albeina II', 'Bräma Jet']) assert.ok(davos.includes(n), n);
  const snow = (await reader('snow-space'))(fixture('snow-space.html'), ELEVEN).map(l => l.name);
  assert.ok(snow.includes('Grafenbergbahn 1'));
  const kitz = (await reader('micado'))(json('micado-kitzski.json'), ELEVEN).map(l => l.name);
  assert.ok(kitz.includes('3S-Bahn') && kitz.includes('Hornbahn I'));
  // Ötztal's kind codes go ("10EUB Giggijoch", "SL Karleskogl"), Gastein's and Schmitten's lift numbers too.
  const soelden = (await reader('oetztal'))(fixture('oetztal-soelden.html'), ELEVEN).map(l => l.name);
  for (const n of ['Giggijoch', 'Karleskogl', 'Gaislachkogl I', 'Hochsölden-Rotkogl']) assert.ok(soelden.includes(n), n);
  const gastein = (await reader('gastein'))(fixture('gastein.html'), ELEVEN).map(l => l.name);
  assert.ok(gastein.includes('Goldbergbahn II') && gastein.includes('Förderbänder Angertal'));
  const schmitten = (await reader('schmitten'))(fixture('schmitten.html'), ELEVEN).map(l => l.name);
  assert.ok(schmitten.includes('trassXpress') && !schmitten.some(n => /Winterwanderweg/.test(n)));
  // Only lifts: not Corvatsch's snow parks, nor the Jungfrau's buses and avalanche levels.
  const corvatsch = (await reader('corvatsch-diavolezza'))(fixture('corvatsch-diavolezza.html'), ELEVEN).map(l => l.name);
  assert.ok(corvatsch.includes("Giand' Alva") && !corvatsch.includes('Superpipe'));
  const jungfrau = (await reader('jungfrau'))(json('jungfrau.json'), ELEVEN).map(l => l.name);
  assert.ok(jungfrau.includes('Eiger Express') && !jungfrau.includes('mässig') && !jungfrau.includes('Dorf Grindelwald'));
  // Kitzsteinhorn's huts and pay desks, in the same tables' neighbours, aren't lifts.
  const kaprun = (await reader('kitzsteinhorn'))(fixture('kitzsteinhorn.html'), ELEVEN).map(l => l.name);
  assert.ok(kaprun.includes('Maisilifte') && !kaprun.some(n => /Kassa|Restaurant|Alm$/.test(n)));
});

test('text and unique', () => {
  assert.equal(text('<span>H1</span>Kohlmaisbahn&nbsp;I &amp; II &#039;x&#x27; '), "H1 Kohlmaisbahn I & II 'x'");
  const u = unique([{ name: 'A', status: 'closed' }, { name: 'a', status: 'open' }, { name: 'B', status: 'open' }]);
  assert.deepEqual(u.map(l => l.status), ['open', 'open']);
});

test('fixtures carry no keys, tokens or tracking ids', async () => {
  const { sanitise } = await import('./sanitise.mjs');
  // A made-up key, built here so no key-shaped string sits in the repository.
  const fake = 'AIza' + 'x'.repeat(35);
  assert.equal(sanitise(`<div data-api-key="${fake}">`), '<div data-api-key="REDACTED">');
  assert.equal(sanitise(`maps.js?v=3&k=${fake}`), 'maps.js?v=3&k=REDACTED');
  assert.equal(sanitise('x.js?key=abc123def&v=2'), 'x.js?key=REDACTED&v=2');
  assert.equal(sanitise('{"apiKey":"s3cr3tvalue","name":"Giggijoch"}'), '{"apiKey":"REDACTED","name":"Giggijoch"}');
  assert.equal(sanitise('dataLayer GTM-K8BH5S6'), 'dataLayer REDACTED');
  assert.equal(sanitise('Zamang Bahn 08:30 - 16:00'), 'Zamang Bahn 08:30 - 16:00');
  const { readdirSync } = await import('node:fs');
  for (const f of readdirSync(join(import.meta.dirname, 'fixtures'))) {
    const body = fixture(f);
    assert.equal(sanitise(body), body, `${f} still has something sanitise.mjs would take out`);
  }
});
