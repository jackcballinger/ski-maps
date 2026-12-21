// Batch 8's readers (Aletsch Arena's status report, Nozawa Onsen's lift map, Fnugg for Geilo) against
// trimmed copies of the real pages (seen on 2026-12-21, run through sanitise.mjs).
//
//     node --test status/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse as reportConnector } from '../readers/report-connector.mjs';
import { parse as nozawa } from '../readers/nozawa.mjs';
import { parse as fnugg } from '../readers/fnugg.mjs';

const fixture = name => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');
const ELEVEN = 11 * 60;

test('report-connector: lifts only, by data-title, with state and kind', () => {
  const lifts = reportConnector(fixture('report-connector-aletsch.html'), ELEVEN);
  assert.deepEqual(lifts.map(l => [l.name, l.status, l.lift_type]),
    [['Mörel – Ried-Mörel', 'open', 'gondola'], ['Trainerlift I Fiescheralp', 'closed', 'surface_lift']]);
});

test('report-connector: out of service is closed, and an open lift is closed after the day', () => {
  const html = fixture('report-connector-aletsch.html').replace('tile-status-text--1"', 'tile-status-text--0"');
  assert.equal(reportConnector(html, ELEVEN)[1].status, 'closed');
  assert.equal(reportConnector(html, 20 * 60)[0].status, 'closed');
});

test('nozawa: state from the picture, lift number dropped, commented-out lifts skipped', () => {
  const html = fixture('nozawa.html');
  assert.deepEqual(nozawa(html, ELEVEN).map(l => [l.name, l.status, l.lift_type]),
    [['Nagasaka Gondola', 'closed', 'gondola'], ['Hikage Gondola', 'closed', 'gondola']]);
  const on = nozawa(html.replace('3_hikageG_off.gif', '3_hikageG_on.gif'), ELEVEN);
  assert.equal(on.find(l => l.name === 'Hikage Gondola').status, 'open');
});

test('fnugg: status 1 open and 0 closed, the area letter dropped', () => {
  const lifts = fnugg(JSON.parse(fixture('fnugg-geilo.json')), ELEVEN);
  assert.deepEqual(lifts.map(l => [l.name, l.status, l.lift_type]), [
    ['Halstensgårdheisen', 'closed', null], ['Fugleleiken', 'closed', null],
    ['Geiloheisen ekspress', 'open', null], ['Slaatta skibånd', 'open', 'magic_carpet'],
  ]);
});
