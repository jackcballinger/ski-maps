// Fetches today's lift status for the resorts in sources.json and writes one file per resort, in
// the shape open-piste gives (so the app reads both the same way), for publishing on the "status"
// release that the app downloads from.
//
//     node status/run.mjs <liftie checkout> <out dir>
//
// Readers: Liftie's (github.com/pirxpilot/liftie, BSD-3-Clause), one per resort, which read each
// resort's own lift status page. Readers of our own go in status/readers/<name>.mjs (what they share
// in status/lib) and are named in sources.json the same way.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { aliased } from './lib/page.mjs';

const [liftieDir, outDir] = process.argv.slice(2).map(p => resolve(p));
if (!liftieDir || !outDir) { console.error('usage: run.mjs <liftie checkout> <out dir>'); process.exit(2); }
const here = import.meta.dirname;
const sources = JSON.parse(await readFile(join(here, 'sources.json'), 'utf8'));
process.env.LIFTIE_USER_AGENT ||= 'Pisteur lift status (github.com/jackcballinger/ski-maps)';

const lib = p => pathToFileURL(join(liftieDir, 'lib', p)).href;
const { default: liftieFetch } = await import(lib('lifts/index.js'));

// Liftie's words, and open-piste's.
const STATUS = { open: 'open', closed: 'closed', hold: 'on_hold', scheduled: 'scheduled' };

async function viaLiftie(id) {
  const { default: descriptor } = await import(lib(`resorts/${id}/resort.json`), { with: { type: 'json' } });
  const resort = { id, ...descriptor };
  const status = await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(new Error('no answer in 60 s')), 60_000);
    liftieFetch(resort, (err, data) => { clearTimeout(timer); err ? fail(err) : ok(data.status || {}); });
  });
  return Object.entries(status).map(([name, s]) => ({ name, status: STATUS[s] })).filter(l => l.status);
}

await mkdir(outDir, { recursive: true });
const summary = {};
let failed = 0;
for (const [slug, src] of Object.entries(sources)) {
  if (slug.startsWith('_')) continue;
  try {
    // A reader gives its lifts, or (for a whole bulletin) { lifts, pistes, updated }.
    const read = src.liftie ? await viaLiftie(src.liftie)
      : await (await import(pathToFileURL(join(here, 'readers', `${src.reader}.mjs`)).href)).default(src);
    const lifts = aliased(Array.isArray(read) ? read : read.lifts, src.aliases);
    const pistes = Array.isArray(read) ? [] : read.pistes ?? [];
    // A reader that finds nothing has most likely met a changed page.
    if (!lifts.length) throw new Error('no lifts found on the page');
    const now = (!Array.isArray(read) && read.updated) || new Date().toISOString();
    const file = `${slug.replace('/', '-')}.json`;
    await writeFile(join(outDir, file), JSON.stringify({ slug, source: src.liftie ? 'liftie' : src.reader, lifts_updated_at: now, lifts, pistes }));
    summary[slug] = { lifts: lifts.length, open: lifts.filter(l => l.status === 'open').length, at: now };
    console.log(`${slug}: ${lifts.length} lifts, ${summary[slug].open} open`);
  } catch (e) {
    failed++;
    summary[slug] = { error: String(e.message || e) };
    console.error(`${slug}: ${e.message || e}`);
    // An empty bulletin replaces the last one, so the app never shows an old day's status as today's:
    // with no lifts named it rules nothing out, as with no bulletin at all.
    await writeFile(join(outDir, `${slug.replace('/', '-')}.json`), JSON.stringify({ slug, error: summary[slug].error, lifts_updated_at: null, lifts: [], pistes: [] }));
  }
}
await writeFile(join(outDir, 'status.json'), JSON.stringify(summary, null, 1));
console.log(`${Object.keys(summary).length - failed} resorts read, ${failed} failed`);
// Readers break now and then; one failing doesn't stop the rest being published.
process.exit(0);
