// infosnow.ch (APG|SGA), the snow report and lift status many Swiss lift companies keep and show on
// their own sites: Crans-Montana, Adelboden, Lenk, Gstaad, Flumserberg, Gryon, Villars, Les Diablerets
// and hundreds more. Its portal fills a resort's page by asking itself for
// ?type=ajax-raw&tab=map-1/dlg-sys&lang=en&e=<resort>&saison=1, which answers with a script writing out
// the report in pieces (sb[sb.length]='…';). The lifts are in the box isCBox<resort>_1: a record each,
// with a state icon (state/3/1.svg open, 2 in preparation, 3 closed or out of service, 0 no info), a
// type icon whose alt names the kind of lift, and the name, often after the lift's letter ("A • Bellalui").
// The report gives one operating time for the whole resort ("Operation times: 08:30 h until 16:30 h").
//
// In sources.json: { "reader": "infosnow", "resorts": [62, 59] }   (infosnow.ch/portal/?p=<resort>)
import { get, lift, minutesNow, text, unique } from '../lib/page.mjs';

const TYPES = [[/^cable car|^aerial|^funispace|^funitel/i, 'cable_car'], [/gondola/i, 'gondola'], [/^chair/i, 'chair_lift'],
  [/^ski lift|^pony|^t-bar|^drag|^rope|^button/i, 'surface_lift'], [/^magic carpet|^conveyor/i, 'magic_carpet'], [/^funicular/i, 'funicular']];

// The report writes accented letters as named entities (&eacute;, &uuml;), which lib's text() leaves alone.
const LATIN = { bull: '•', middot: '·', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', szlig: 'ß', eacute: 'é', egrave: 'è',
  ecirc: 'ê', euml: 'ë', agrave: 'à', aacute: 'á', acirc: 'â', auml: 'ä', ccedil: 'ç', icirc: 'î', iuml: 'ï', igrave: 'ì',
  ocirc: 'ô', ouml: 'ö', ograve: 'ò', oacute: 'ó', ucirc: 'û', uuml: 'ü', ugrave: 'ù', uacute: 'ú', Eacute: 'É', Auml: 'Ä',
  Ouml: 'Ö', Uuml: 'Ü', Egrave: 'È', Agrave: 'À' };
const decode = s => text(s.replace(/&([A-Za-z]+);/g, (m, e) => LATIN[e] ?? m));
// Things the report lists with the lifts that aren't lifts.
const NOT_LIFTS = /swing|sledg|toboggan|tubing|zip/i;

const mins = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** The report's HTML out of the script the portal answers with. */
export function report(raw) {
  return [...raw.matchAll(/sb\[sb\.length\]='((?:[^'\\]|\\.)*)';/g)].map(m => m[1].replace(/\\(.)/g, '$1')).join('');
}

export function parse(raw, now) {
  const html = report(raw);
  const box = html.match(/id="isCBox\d+_1"[^>]*>([\s\S]*?)(?=<div class="isBreakBox"|$)/);
  if (!box) return [];
  const t = html.match(/Operation times:\s*(\d{1,2}:\d{2})\s*h\s*until\s*(\d{1,2}:\d{2})/);
  const h = t ? t.slice(1).map(x => x.padStart(5, '0')) : null;
  const lifts = [];
  for (const m of box[1].matchAll(/<div class="isRec">([\s\S]*?)<div class="isClear">/g)) {
    const r = m[1];
    const state = r.match(/pics\/state\/\d+\/(\d)\.svg/)?.[1];
    const alt = r.match(/pics\/svg\/color\/[\d-]+\.svg" alt="([^"]*)"/)?.[1] ?? '';
    const name = decode(r.match(/class="isTxt">([\s\S]*?)<\/div>/)?.[1] ?? '').replace(/^[A-Z0-9]{1,4}\s*•\s*/, '');
    if (!name || state === undefined || NOT_LIFTS.test(alt)) continue;
    let l;
    if (state === '1') l = lift(name, 'open', { hours: h, now });
    else {
      l = lift(name, 'closed', { hours: h, now });
      // In preparation: still to open today, until the lifts' closing time.
      if (state === '2' && now < mins(h?.[1] ?? '16:30')) l.status = 'scheduled';
    }
    l.lift_type = TYPES.find(([re]) => re.test(alt))?.[1] ?? (alt || null);
    lifts.push(l);
  }
  return unique(lifts);
}

export default async function read({ resorts, zone = 'Europe/Zurich' }) {
  const lifts = [];
  for (const e of [].concat(resorts)) {
    if (lifts.length) await new Promise(ok => setTimeout(ok, 2000));
    const raw = await get(`https://infosnow.ch/portal/?type=ajax-raw&tab=map-1/dlg-sys&lang=en&e=${e}&saison=1&ref=contentBox`);
    lifts.push(...parse(raw, minutesNow(zone)));
  }
  return unique(lifts);
}
