// Reads avalanche bulletins in CAAMLv6 JSON (caaml.org/Schemas/BulletinEAWS/v6.0), the form every service in
// services.json publishes, down to what the app shows: each region's danger level for the day.

/** EAWS danger levels by CAAML's words. "no_snow" and "no_rating" are not levels: such a region gets none. */
export const LEVELS = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };

/** "2200" → 2200, "treeline" stays "treeline", anything else null. */
function bound(v) {
  if (v == null || v === '') return null;
  if (/^\d+$/.test(String(v))) return Number(v);
  return String(v).toLowerCase() === 'treeline' ? 'treeline' : null;
}

/**
 * One region's ratings from one bulletin, as { level, from, until, published, ratings: [{ level, above, below, period }] }.
 * level is the highest of the ratings; null when the bulletin gives no rating that is a level.
 */
function ratingsOf(b) {
  const ratings = [];
  for (const r of b.dangerRatings ?? []) {
    const level = LEVELS[r.mainValue];
    if (!level) continue;
    const e = r.elevation ?? {};
    const period = r.validTimePeriod === 'earlier' ? 'am' : r.validTimePeriod === 'later' ? 'pm' : null;
    ratings.push({ level, above: bound(e.lowerBound), below: bound(e.upperBound), period });
  }
  return ratings;
}

/**
 * Every region a CAAMLv6 document rates, by region id:
 * { level, name, from, until, published, ratings }. Regions without a level are left out.
 */
export function parseCaaml(doc) {
  const out = {};
  for (const b of doc?.bulletins ?? []) {
    const ratings = ratingsOf(b);
    if (!ratings.length) continue;
    const level = Math.max(...ratings.map(r => r.level));
    const from = b.validTime?.startTime ?? null, until = b.validTime?.endTime ?? null;
    // A bulletin that can't say when it holds can't be shown as today's.
    if (!from || !until || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(until))) continue;
    for (const r of b.regions ?? []) {
      if (!r?.regionID) continue;
      const known = out[r.regionID];
      // A region twice (it shouldn't be) keeps the higher level.
      if (known && known.level >= level) continue;
      out[r.regionID] = { level, name: r.name ?? r.regionID, from, until, published: b.publicationTime ?? null, ratings };
    }
  }
  return out;
}

/**
 * What one service says for an area: the highest level over the area's regions that it rates, and how the worst
 * region's rating splits by height and time of day. null when it rates none of them or the bulletin has run out at [now].
 * missing lists the area's regions of this service that the bulletin doesn't rate (out of season, say).
 */
export function forArea(rated, regionIds, now = new Date()) {
  const got = regionIds.filter(id => rated[id] && Date.parse(rated[id].until) > now.getTime());
  if (!got.length) return null;
  const worst = got.reduce((a, b) => (rated[b].level > rated[a].level ? b : a));
  const w = rated[worst];
  const until = got.map(id => rated[id].until).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  const from = got.map(id => rated[id].from).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  return {
    level: w.level,
    // The day the bulletin is for: the one its validity ends in, in Central European time (its services' time).
    date: dayIn(until, 'Europe/Vienna', -1),
    from, until,
    published: got.map(id => rated[id].published).filter(Boolean).sort().at(-1) ?? null,
    regions: got.map(id => ({ id, name: rated[id].name, level: rated[id].level })),
    ratings: w.ratings,
    missing: regionIds.filter(id => !got.includes(id)),
  };
}

/** The local date (YYYY-MM-DD) in [zone] of an instant, a minute moved by [nudgeMinutes] (so 17:00 sharp counts as the day before's). */
export function dayIn(iso, zone, nudgeMinutes = 0) {
  const t = new Date(Date.parse(iso) + nudgeMinutes * 60_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
}
