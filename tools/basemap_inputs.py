"""Cuts the raw inputs for an area's background map down to what the renderer needs.

    basemap_inputs.py <area id> --dem <dir of .hgt> --osm overpass.json --out <dir>

<area id> names a file in areas/, which gives the area's box.

Writes dem.npz (elevation over the area's box plus a margin, as a grid with its bounds) and
osm.json.gz (woods, glaciers, water, buildings, roads, railways, peaks: kind and outline only).
Run by .github/workflows/build.yml, which fetches the raw inputs; nothing here uses the network.
"""
import argparse, gzip, json, math, os, sys
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('area'); ap.add_argument('--dem', required=True); ap.add_argument('--osm', required=True); ap.add_argument('--out', required=True)
args = ap.parse_args()
HERE = os.path.dirname(os.path.abspath(__file__))
_a = json.load(open(os.path.join(HERE, '..', 'areas', args.area + '.json')))
SOUTH, WEST, NORTH, EAST = _a['south'], _a['west'], _a['north'], _a['east']
M = 0.02
s, w, n, e = SOUTH - M, WEST - M, NORTH + M, EAST + M

# ---- elevation: one grid over the box, at the tiles' own spacing ------------------------------
def tile(lat0, lon0):
    name = f"{'N' if lat0 >= 0 else 'S'}{abs(lat0):02d}{'E' if lon0 >= 0 else 'W'}{abs(lon0):03d}.hgt"
    path = os.path.join(args.dem, name)
    if not os.path.exists(path): sys.exit(f'missing elevation tile {name}')
    k = int(round(math.sqrt(os.path.getsize(path) / 2)))
    a = np.fromfile(path, dtype='>i2').reshape(k, k).astype(np.int16)
    a[a < -1000] = 0
    return a
la0, la1, lo0, lo1 = math.floor(s), math.floor(n), math.floor(w), math.floor(e)
rows = []
for la in range(la1, la0 - 1, -1):                       # north to south
    row = [tile(la, lo) for lo in range(lo0, lo1 + 1)]
    row = [t[:, :-1] if i < len(row) - 1 else t for i, t in enumerate(row)]      # neighbours share an edge
    rows.append(np.hstack(row))
rows = [r[:-1] if i < len(rows) - 1 else r for i, r in enumerate(rows)]
grid = np.vstack(rows)
per = (grid.shape[0] - 1) / (la1 + 1 - la0)              # cells per degree
r0 = int(math.floor((la1 + 1 - n) * per)); r1 = int(math.ceil((la1 + 1 - s) * per)) + 1
c0 = int(math.floor((w - lo0) * per)); c1 = int(math.ceil((e - lo0) * per)) + 1
cut = grid[r0:r1, c0:c1]
bounds = dict(north=la1 + 1 - r0 / per, south=la1 + 1 - (r1 - 1) / per, west=lo0 + c0 / per, east=lo0 + (c1 - 1) / per)
os.makedirs(args.out, exist_ok=True)
np.savez_compressed(os.path.join(args.out, 'dem.npz'), z=cut, **bounds)
print('dem', cut.shape, bounds, int(cut.min()), int(cut.max()))

# ---- OpenStreetMap: kind and shape only -----------------------------------------------------
def kind(t):
    nat, land = t.get('natural'), t.get('landuse')
    if nat == 'wood' or land == 'forest': return 'wood'
    if nat == 'glacier': return 'glacier'
    if nat == 'water' or t.get('waterway') == 'riverbank': return 'water'
    if nat in ('scree', 'bare_rock'): return 'rock'
    if t.get('waterway') in ('river', 'stream'): return t['waterway']
    if 'building' in t: return 'building'
    if 'highway' in t:
        h = t['highway']
        return 'road1' if h in ('motorway', 'trunk', 'primary') else 'road2' if h in ('secondary', 'tertiary') else 'road3'
    if 'railway' in t: return 'rail'
    return None
def pts(g): return [[round(p['lon'], 5), round(p['lat'], 5)] for p in g]
def rings(members, role):
    """Joins a relation's member ways end to end into closed rings."""
    ways = [pts(m['geometry']) for m in members if m.get('type') == 'way' and m.get('role', 'outer') == role and m.get('geometry')]
    out = []
    while ways:
        ring = ways.pop()
        grew = True
        while ring[0] != ring[-1] and grew:
            grew = False
            for i, wy in enumerate(ways):
                if wy[0] == ring[-1]: ring += wy[1:]
                elif wy[-1] == ring[-1]: ring += wy[-2::-1]
                elif wy[-1] == ring[0]: ring = wy[:-1] + ring
                elif wy[0] == ring[0]: ring = wy[:0:-1] + ring
                else: continue
                ways.pop(i); grew = True; break
        if len(ring) >= 4 and ring[0] == ring[-1]: out.append(ring)
    return out
feats, peaks, counts = [], [], {}
for el in json.load(open(args.osm)).get('elements', []):
    t = el.get('tags', {})
    if el['type'] == 'node':
        if t.get('natural') in ('peak', 'saddle') and t.get('name'):
            try: ele = int(float(str(t.get('ele', '')).replace('m', '').strip()))
            except ValueError: ele = None
            peaks.append(dict(n=t['name'], k=t['natural'], e=ele, lon=round(el['lon'], 5), lat=round(el['lat'], 5)))
        continue
    k = kind(t)
    if k is None: continue
    area = k in ('wood', 'glacier', 'water', 'rock', 'building')
    if el['type'] == 'way' and el.get('geometry'):
        g = pts(el['geometry'])
        if area and (len(g) < 4 or g[0] != g[-1]): continue
        feats.append(dict(k=k, o=[g]) if area else dict(k=k, l=g))
    elif el['type'] == 'relation' and area:
        outer = rings(el.get('members', []), 'outer')
        if outer: feats.append(dict(k=k, o=outer, i=rings(el.get('members', []), 'inner')))
    else: continue
    counts[k] = counts.get(k, 0) + 1
with gzip.open(os.path.join(args.out, 'osm.json.gz'), 'wt', encoding='utf-8') as f:
    json.dump(dict(features=feats, peaks=peaks), f, ensure_ascii=False, separators=(',', ':'))
print('osm', counts, 'peaks', len(peaks), {f: os.path.getsize(os.path.join(args.out, f)) for f in os.listdir(args.out)})
