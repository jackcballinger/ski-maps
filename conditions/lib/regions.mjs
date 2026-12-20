// Which avalanche warning regions a ski area lies in: the EAWS micro-regions (gitlab.com/eaws/eaws-regions,
// CC0) that hold the area's lift stations. Pure functions, so the mapping can be tested without the network.

/** Ray casting over one ring of [lon, lat] points. */
function inRing([lon, lat], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A point [lon, lat] inside a GeoJSON Polygon or MultiPolygon (holes respected). */
export function inGeometry(point, geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  return polys.some(([outer, ...holes]) => inRing(point, outer) && !holes.some(h => inRing(point, h)));
}

/** The micro-regions in force on [day] (YYYY-MM-DD): the files keep old outlines too, with an end date. */
export function current(features, day) {
  return features.filter(f => {
    const { start_date: from, end_date: to } = f.properties;
    return (!from || from <= day) && (!to || to > day);
  });
}

/**
 * The regions holding any of [points] ([lat, lon] pairs), and how many points fell in none of [features].
 * [features] should be current() ones, from every provider near the area, covered by us or not.
 */
export function regionsOf(points, features) {
  const ids = new Set();
  let outside = 0;
  for (const [lat, lon] of points) {
    const f = features.find(f => inGeometry([lon, lat], f.geometry));
    if (f) ids.add(f.properties.id); else outside++;
  }
  return { regions: [...ids].sort(), outside };
}

/**
 * The warning service a micro-region id belongs to, of [providers] (EAWS outline ids such as "AT-07", "CH", "IT-32-BZ"):
 * the longest that prefixes it, so "IT-32-BZ-01" is "IT-32-BZ" and not a service "IT-32".
 */
export function providerOf(id, providers) {
  return [...providers].sort((a, b) => b.length - a.length).find(p => id === p || id.startsWith(p + '-')) ?? null;
}
