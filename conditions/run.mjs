// Mountain conditions for each Pisteur area: the avalanche danger level from the official warning services
// (services.json) and the snow and weather forecast from Open-Meteo. One small file per area, for the
// "conditions" release that the app downloads from.
//
//     node conditions/run.mjs <out dir>
//
// Polite by design: a few runs a day, one request per warning service and one to Open-Meteo per 50 points,
// each naming this project in its User-Agent and nothing about anyone.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseCaaml, forArea } from './lib/caaml.mjs';
import { forecastUrl, areaForecast } from './lib/forecast.mjs';
import { providerOf } from './lib/regions.mjs';

export const UA = 'Pisteur conditions (github.com/jackcballinger/ski-maps)';
export const OPEN_METEO = { text: 'Weather data by Open-Meteo.com', link: 'https://open-meteo.com/', licence: 'CC BY 4.0' };

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}

/**
 * One area's file from what was fetched: [rated] is each service's parseCaaml() result (missing when its bulletin
 * couldn't be had), [forecast] the areaForecast() or null. A region whose service isn't read, whose bulletin failed
 * or which the bulletin doesn't rate is listed in uncovered, and complete is only true with none.
 */
export function areaFile(id, area, services, rated, forecast, now = new Date()) {
  let avalanche = null;
  if (area.regions.length) {
    const byService = {};
    for (const r of area.regions) (byService[providerOf(r, Object.keys(services).concat(PROVIDERS)) ?? r] ??= []).push(r);
    const reports = [], uncovered = [];
    for (const [p, ids] of Object.entries(byService)) {
      const s = services[p];
      const got = s && rated[p] ? forArea(rated[p], ids, now) : null;
      if (!got) { uncovered.push(...ids.map(r => ({ id: r, service: p }))); continue; }
      uncovered.push(...got.missing.map(r => ({ id: r, service: p })));
      const { missing, ...rest } = got;
      reports.push({ service: s.name, provider: p, credit: s.credit, link: s.link.replace('{date}', got.date), ...rest });
    }
    avalanche = { reports, uncovered, complete: uncovered.length === 0 && !area.outside };
  }
  return {
    area: id, updated: now.toISOString(),
    avalanche, forecast: forecast ? { ...forecast, credit: OPEN_METEO } : null,
  };
}

// The EAWS services near our areas that aren't read, so their regions are named as such rather than unknown.
const PROVIDERS = ['AD', 'FR', 'ES-CT-L', 'ES-CT', 'SI'];

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const outDir = resolve(process.argv[2] ?? '');
  if (!process.argv[2]) { console.error('usage: run.mjs <out dir>'); process.exit(2); }
  const here = import.meta.dirname;
  const areas = Object.fromEntries(Object.entries(JSON.parse(await readFile(join(here, 'areas.json'), 'utf8'))).filter(([k]) => !k.startsWith('_')));
  const services = Object.fromEntries(Object.entries(JSON.parse(await readFile(join(here, 'services.json'), 'utf8'))).filter(([k]) => !k.startsWith('_')));
  const summary = { bulletins: {}, forecast: null, areas: {} };

  // Only the services some area needs.
  const needed = new Set(Object.values(areas).flatMap(a => a.regions.map(r => providerOf(r, Object.keys(services)))).filter(Boolean));
  const rated = {};
  for (const p of needed) {
    try {
      rated[p] = parseCaaml(await get(services[p].api));
      summary.bulletins[p] = Object.keys(rated[p]).length;
      console.log(`${p}: ${summary.bulletins[p]} regions rated`);
    } catch (e) { summary.bulletins[p] = String(e.message || e); console.error(`${p}: ${e.message || e}`); }
  }

  // Each area's top and bottom, 50 points to a request.
  const points = Object.entries(areas).flatMap(([id, a]) => [{ id, end: 'top', ...a.top }, { id, end: 'bottom', ...a.bottom }]);
  const answers = {};
  try {
    for (let i = 0; i < points.length; i += 50) {
      const chunk = points.slice(i, i + 50);
      const got = await get(forecastUrl(chunk));
      const list = Array.isArray(got) ? got : [got];
      chunk.forEach((p, k) => { (answers[p.id] ??= {})[p.end] = list[k]; });
    }
    summary.forecast = 'ok';
  } catch (e) { summary.forecast = String(e.message || e); console.error(`Open-Meteo: ${e.message || e}`); }

  await mkdir(outDir, { recursive: true });
  const now = new Date();
  for (const [id, a] of Object.entries(areas)) {
    const f = answers[id] ? areaForecast(answers[id].top, answers[id].bottom, { top: a.top.ele, bottom: a.bottom.ele }) : null;
    const file = areaFile(id, a, services, rated, f, now);
    await writeFile(join(outDir, `${id}.json`), JSON.stringify(file));
    const levels = file.avalanche?.reports.map(r => `${r.provider} ${r.level}`).join(', ') || 'no level';
    summary.areas[id] = { avalanche: levels, complete: file.avalanche?.complete ?? null, forecast: !!f };
    console.log(`${id}: ${levels}${file.avalanche && !file.avalanche.complete ? ' (partial)' : ''}, forecast ${f ? 'yes' : 'no'}`);
  }
  await writeFile(join(outDir, 'conditions.json'), JSON.stringify(summary, null, 1));
}
