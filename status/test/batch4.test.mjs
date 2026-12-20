// The readers added with batch 4 of areas (Scandinavia, Japan, Andorra, Italy), against pages saved from the
// resorts' own sites on 2026-12-20 in the evening, Europe's time (early morning of the 21st in Japan),
// trimmed to the part read.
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
const HAKUBA = ['ABLE Hakuba GORYU', 'Hakuba47 Mountain Resort', 'Hakuba Happo-One Snow Resort', 'Hakuba Iwatake Snow Field', 'Tsugaike Mountain Resort'];

// [reader, fixture, options, lifts, open at 11:00, a lift that must be there, as it should read at 11:00]
const CASES = [
  ['skistar', fixture('skistar-are.html'), { coded: true }, 48, 36, { name: 'Å31 - VM6:an', status: 'open', lift_type: null, opening_time: '09:30', closing_time: '15:00' }],
  ['skistar', fixture('skistar-trysil.html'), {}, 39, 18, { name: 'Toppekspressen', status: 'open', lift_type: null, opening_time: '09:00', closing_time: '15:30' }],
  ['ruka', json('ruka.json'), {}, 22, 16, { name: 'Village Express', status: 'open', lift_type: '6person chair', opening_time: '09:30', closing_time: '19:00' }],
  ['grandvalira-resorts', fixture('grandvalira-resorts-pal.html'), {}, 25, 10, { name: 'Setúria', status: 'closed', lift_type: 'chair_lift', opening_time: null, closing_time: null }],
  ['grandvalira-resorts', fixture('grandvalira-resorts-ordino.html'), {}, 16, 5, { name: 'Tristaina', status: 'open', lift_type: 'gondola', opening_time: null, closing_time: null }],
  ['bormio', fixture('bormio.html'), { panels: ['Bormio'] }, 12, 7, { name: 'Bormio - Bormio 2000', status: 'open', lift_type: 'gondola', opening_time: '08:30', closing_time: '17:00' }],
  ['skicivetta', fixture('skicivetta.html'), {}, 22, 11, { name: 'Pecol/Pian del Crep', status: 'open', lift_type: 'gondola', opening_time: '08:30', closing_time: '16:30' }],
  // Saved before the lifts opened: one running already, eleven on stand-by.
  ['hakuba-valley', fixture('hakuba-valley.html'), { resorts: HAKUBA }, 62, 1, { name: 'Alpen Quad', status: 'scheduled', lift_type: null, opening_time: null, closing_time: null }],
];

for (const [name, body, options, total, open, sample] of CASES) {
  test(`${name}: ${sample.name}`, async () => {
    const parse = await reader(name);
    const lifts = parse(body, ELEVEN, options);
    assert.equal(lifts.length, total);
    assert.equal(count(lifts, 'open'), open);
    assert.deepEqual(named(lifts, sample.name), sample);
    for (const l of lifts) assert.ok(l.name && !/^(lift name|name|impianto|status)$/i.test(l.name), l.name);
    // Late in the evening a lift open today is shut for the day, unless it runs into the night (Ruka's lifts to 19:00 and later).
    const evening = l => l.closing_time && (l.closing_time < l.opening_time || l.closing_time > '21:00');
    assert.equal(parse(body, NINE_PM, options).filter(l => l.status === 'open' && !evening(l)).length, 0);
  });
}

test('names as the map gives them', async () => {
  // SkiStar's code in front only when asked, as Åre's map has it and Trysil's mostly doesn't.
  const trysil = (await reader('skistar'))(fixture('skistar-trysil.html'), ELEVEN).map(l => l.name);
  assert.ok(trysil.includes('Trysilgondolen') && !trysil.some(n => /^T7 /.test(n)));
  const are = (await reader('skistar'))(fixture('skistar-are.html'), ELEVEN, { coded: true }).map(l => l.name);
  assert.ok(are.includes('D3 - Duveds Linbana') && are.includes('B37 - Sadelexpressen'));
  // Ruka's map letters, Pal Arinsal's kinds of lift and Bormio's lift numbers go.
  const ruka = (await reader('ruka'))(json('ruka.json'), ELEVEN).map(l => l.name);
  assert.ok(ruka.includes('Saarua Express') && !ruka.some(n => /\([A-Z]\)$|coaster/i.test(n)));
  const pal = (await reader('grandvalira-resorts'))(fixture('grandvalira-resorts-pal.html'), ELEVEN).map(l => l.name);
  assert.ok(pal.includes('Els Orriols') && pal.includes('La Tossa I') && pal.includes('Serra I') && !pal.some(n => /chairlift|telecadira/i.test(n)));
  const bormio = (await reader('bormio'))(fixture('bormio.html'), ELEVEN, { panels: ['Bormio'] }).map(l => l.name);
  assert.ok(bormio.includes('Scoiattoli 1') && !bormio.some(n => /^\d/.test(n)));
  // Only lifts: not Civetta's slopes, nor Pal Arinsal's.
  const civetta = (await reader('skicivetta'))(fixture('skicivetta.html'), ELEVEN).map(l => l.name);
  assert.ok(civetta.includes('Fertazza') && !civetta.includes('Lendina'));
  assert.ok(!pal.includes('Coll de la Botella'));
  // Hakuba: night and sunrise sessions aren't lifts of their own, and other resorts' lifts stay out.
  const hakuba = (await reader('hakuba-valley'))(fixture('hakuba-valley.html'), ELEVEN, { resorts: HAKUBA }).map(l => l.name);
  assert.ok(hakuba.includes('Toomi Sky Four Lift') && !hakuba.some(n => /Night|Sunrise/.test(n)) && !hakuba.includes('Cortina 1st Pair Lift'));
});
