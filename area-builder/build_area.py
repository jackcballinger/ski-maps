"""Builds everything the app needs for one ski area: the graph of pistes and lifts, the places to
start from, the places to stop, the relief picture and a small description of the lot.

    build_area.py <area id> --tiles <skimap dir> --dem <dir of .hgt> [--osm overpass.json] --out <dir>

- <area id> is a key of areas.json, which gives the area's name, box, sectors and live feeds.
- --tiles is OpenSkiData cut into zoom-12 squares (frontend/public/skimap in kcluit/monkeysnow).
- --dem holds SRTM .hgt tiles covering the box (N45E006.hgt ...), 1 or 3 arc-second.
- --osm is an Overpass reply with the area's villages, places to eat, hotels and lifts' details (see build-area.yml).

Run by .github/workflows/build-area.yml, which fetches the inputs; nothing here uses the network.
"""
import argparse, collections, json, math, os, re, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from add_lodging import lodging_stops

ap = argparse.ArgumentParser()
ap.add_argument('area'); ap.add_argument('--tiles', required=True); ap.add_argument('--dem', required=True)
ap.add_argument('--osm'); ap.add_argument('--out', required=True)
args = ap.parse_args()
HERE = os.path.dirname(os.path.abspath(__file__))
AREA = json.load(open(os.path.join(HERE, 'areas.json')))[args.area]
SOUTH, WEST, NORTH, EAST = AREA['bbox']

# ---- elevation -------------------------------------------------------------------------------
_tiles = {}
def _tile(lat0, lon0):
    key = (lat0, lon0)
    if key not in _tiles:
        name = f"{'N' if lat0 >= 0 else 'S'}{abs(lat0):02d}{'E' if lon0 >= 0 else 'W'}{abs(lon0):03d}.hgt"
        path = os.path.join(args.dem, name)
        if not os.path.exists(path): sys.exit(f'missing elevation tile {name}')
        n = int(round(math.sqrt(os.path.getsize(path) / 2)))
        a = np.fromfile(path, dtype='>i2').reshape(n, n).astype(np.float32)
        a[a < -1000] = 0          # voids
        _tiles[key] = a
    return _tiles[key]
def ele_ll(lat, lon):
    lat0, lon0 = math.floor(lat), math.floor(lon)
    a = _tile(lat0, lon0); n = a.shape[0]
    fy = (lat0 + 1 - lat) * (n - 1); fx = (lon - lon0) * (n - 1)
    r = min(int(fy), n - 2); c = min(int(fx), n - 2); ty = fy - r; tx = fx - c
    return float((a[r, c] * (1 - tx) + a[r, c + 1] * tx) * (1 - ty) + (a[r + 1, c] * (1 - tx) + a[r + 1, c + 1] * tx) * ty)

LAT0, LON0 = (SOUTH + NORTH) / 2, (WEST + EAST) / 2
KX = math.cos(math.radians(LAT0)) * 111320; KY = 110540
def xy(lat, lon): return ((lon - LON0) * KX, (lat - LAT0) * KY)
def ll(p): return (p[1] / KY + LAT0, p[0] / KX + LON0)
def ele(p): return ele_ll(*ll(p))
def key(p): return (round(p[0] * 10), round(p[1] * 10))
def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
def inside(lat, lon): return SOUTH <= lat <= NORTH and WEST <= lon <= EAST

# ---- pistes and lifts from the tiles ----------------------------------------------------------
def tile_xy(lat, lon, z=12):
    n = 2 ** z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
x0, y0 = tile_xy(NORTH, WEST); x1, y1 = tile_xy(SOUTH, EAST)
feats, seen = [], set()
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        p = os.path.join(args.tiles, '12', str(x), f'{y}.json')
        if not os.path.exists(p): continue
        for f in json.load(open(p)):
            if f['id'] not in seen: seen.add(f['id']); feats.append(f)
DIFF = {'novice': 0, 'easy': 1, 'intermediate': 2, 'advanced': 3, 'expert': 4, 'freeride': 4, 'extreme': 4, None: 1}
# A lift that only exists on paper, but is mapped as if it ran (Bormio's "(progetto) Ciuk-La Rocca"):
# routes must never use it.
NOT_BUILT = re.compile(r'\b(progetto|in progetto|project|projet|projekt|proposed|planned|geplant|in costruzione|under construction|en construction|im bau)\b', re.I)
# Names that belong to ski-touring routes, in the languages of the areas Pisteur covers.
SKI_TOUR = re.compile(r'(ski ?tour|skitour|randonn[ée]e (à|a) ski|ski de randonn[ée]e|scialpinism|sci alpinismo|skitur|haute route)', re.I)
ways = []
for f in feats:
    if f.get('area') or f['kind'] not in ('downhill', 'lift'): continue
    if f['kind'] == 'lift' and NOT_BUILT.search(f.get('name') or ''): continue
    if not all(inside(la, lo) for la, lo in f['coords']): continue
    pts = []
    for la, lo in f['coords']:
        p = xy(la, lo)
        if not pts or key(p) != key(pts[-1]): pts.append(p)
    if len(pts) < 2: continue
    nm = f.get('name')
    if nm and f['kind'] == 'downhill':
        # OpenSkiData joins the way's own name with the names of the routes it is part of ("skitour: Arolla - Verbier,
        # randonnée à ski: Arolla - Verbier"). A ski-touring route's name must never label a piste, and a way named only
        # for a ski tour, with no grade of its own, is the tour itself: routes must never send anyone up or down it.
        parts = [q.strip() for q in nm.split(',') if q.strip()]
        own = [q for q in parts if not SKI_TOUR.search(q)]
        if not own and not f.get('difficulty'): continue
        nm = own[-1] if own else None
    w = dict(id=f['id'], lift=f['kind'] == 'lift', name=nm, pts=pts)
    e0, e1 = ele(pts[0]), ele(pts[-1])
    if w['lift']:
        w['lt'] = f.get('liftType') or 'chair_lift'
        if e0 > e1 + 5: pts.reverse()
        w['bidir'] = w['lt'] in ('gondola', 'cable_car', 'funicular', 'rack_railway')
    else:
        w['d'] = DIFF.get(f.get('difficulty'), 1)
        if e1 > e0 + 10: pts.reverse()
    ways.append(w)
print('ways', len(ways), 'lifts', sum(w['lift'] for w in ways))
if not ways: sys.exit('no pistes or lifts in that box')

CELL = 100.0
def build_grid():
    g = collections.defaultdict(list)
    for wi, w in enumerate(ways):
        if w['lift']: continue
        for si in range(len(w['pts']) - 1):
            a, b = w['pts'][si], w['pts'][si + 1]
            for cx in range(int(math.floor(min(a[0], b[0]) / CELL)), int(math.floor(max(a[0], b[0]) / CELL)) + 1):
                for cy in range(int(math.floor(min(a[1], b[1]) / CELL)), int(math.floor(max(a[1], b[1]) / CELL)) + 1):
                    g[(cx, cy)].append((wi, si))
    return g
def apply_inserts(ins):
    for wi, lst in ins.items():
        w = ways[wi]; bys = collections.defaultdict(list)
        for si, t, p in lst: bys[si].append((t, p))
        new = []
        for si, p in enumerate(w['pts']):
            new.append(p)
            for t, q in sorted(bys.get(si, [])):
                if key(q) != key(new[-1]) and (si + 1 >= len(w['pts']) or key(q) != key(w['pts'][si + 1])): new.append(q)
        w['pts'] = new

# Where two pistes cross, a skier can change from one to the other.
g = build_grid(); ins = collections.defaultdict(list); done = set()
for cell, segs in g.items():
    for i in range(len(segs)):
        for j in range(i + 1, len(segs)):
            (wa, sa), (wb, sb) = segs[i], segs[j]
            if wa == wb or (wa, sa, wb, sb) in done: continue
            done.add((wa, sa, wb, sb))
            a, b = ways[wa]['pts'][sa], ways[wa]['pts'][sa + 1]; c, d = ways[wb]['pts'][sb], ways[wb]['pts'][sb + 1]
            if {key(a), key(b)} & {key(c), key(d)}: continue
            r = (b[0] - a[0], b[1] - a[1]); s = (d[0] - c[0], d[1] - c[1]); den = r[0] * s[1] - r[1] * s[0]
            if abs(den) < 1e-9: continue
            t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den; u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
            if 0 <= t <= 1 and 0 <= u <= 1:
                p = (a[0] + t * r[0], a[1] + t * r[1])
                for q in (a, b, c, d):
                    if dist(p, q) < 1.0: p = q
                ins[wa].append((sa, t, p)); ins[wb].append((sb, u, p))
apply_inserts(ins)

# Lift stations and piste ends that sit close to a piste or another lift are joined by a short link.
g = build_grid(); ins = collections.defaultdict(list); conns = {}
def near_pistes(p, rad, skip=None):
    best = {}
    cx, cy = int(math.floor(p[0] / CELL)), int(math.floor(p[1] / CELL)); k = int(rad // CELL) + 1
    for ax in range(cx - k, cx + k + 1):
        for ay in range(cy - k, cy + k + 1):
            for wi, si in g.get((ax, ay), []):
                if wi == skip: continue
                a, b = ways[wi]['pts'][si], ways[wi]['pts'][si + 1]
                vx, vy = b[0] - a[0], b[1] - a[1]; L2 = vx * vx + vy * vy
                t = max(0, min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L2)) if L2 else 0
                q = (a[0] + t * vx, a[1] + t * vy); dd = dist(p, q)
                if dd <= rad and (wi not in best or dd < best[wi][0]): best[wi] = (dd, si, t, q)
    out = []
    for wi, (dd, si, t, q) in best.items():
        a, b = ways[wi]['pts'][si], ways[wi]['pts'][si + 1]
        if dist(q, a) < 3: q = a
        elif dist(q, b) < 3: q = b
        else: ins[wi].append((si, t, q))
        out.append((wi, dd, q))
    return out
def conn(a, b):
    if key(a) != key(b): conns[(key(a), key(b))] = (a, b)
for wi, w in enumerate(ways):
    if w['lift']:
        base, top = w['pts'][0], w['pts'][-1]
        exits = [top] + ([base] if w['bidir'] else []); entries = [base] + ([top] if w['bidir'] else [])
        for E in exits:
            for wj, dd, q in near_pistes(E, 70):
                if ele(q) <= ele(E) + 10: conn(E, q)
            for o in ways:
                if o is w or not o['lift']: continue
                for B in [o['pts'][0]] + ([o['pts'][-1]] if o['bidir'] else []):
                    dd = dist(E, B)
                    if dd <= 120 and ele(B) <= ele(E) + 15: conn(E, B)
                    elif dd <= 400 and abs(ele(B) - ele(E)) <= 30: conn(E, B)
        for B in entries:
            for wj, dd, q in near_pistes(B, 70):
                if ele(B) <= ele(q) + 8: conn(q, B)
    else:
        e, s = w['pts'][-1], w['pts'][0]
        for wj, dd, q in near_pistes(e, 40, skip=wi):
            if dd > 0.5 and ele(q) <= ele(e) + 5: conn(e, q)
        for wj, dd, q in near_pistes(s, 40, skip=wi):
            if dd > 0.5 and ele(s) <= ele(q) + 5: conn(q, s)
apply_inserts(ins)

cnt = collections.Counter()
for w in ways:
    if w['lift']: cnt[key(w['pts'][0])] += 2; cnt[key(w['pts'][-1])] += 2
    else:
        for i, p in enumerate(w['pts']): cnt[key(p)] += 2 if i in (0, len(w['pts']) - 1) else 1
for (ka, kb) in conns: cnt[ka] += 2; cnt[kb] += 2
nodes = {}; npos = []
def nid(p):
    k = key(p)
    if k not in nodes: nodes[k] = len(npos); npos.append(p)
    return nodes[k]
def stats(pts):
    cum = [0]
    for i in range(1, len(pts)): cum.append(cum[-1] + dist(pts[i - 1], pts[i]))
    L = cum[-1]; n = max(1, int(round(L / 25))); el = []; j = 0
    for i in range(n + 1):
        s = L * i / n
        while j < len(pts) - 2 and cum[j + 1] < s: j += 1
        seg = cum[j + 1] - cum[j]; t = (s - cum[j]) / seg if seg else 0
        el.append(ele((pts[j][0] + t * (pts[j + 1][0] - pts[j][0]), pts[j][1] + t * (pts[j + 1][1] - pts[j][1]))))
    step = L / n; drop = climb = flat = up = 0; mg = 0
    for i in range(n):
        dz = el[i] - el[i + 1]; gr = dz / step if step else 0
        if dz > 0: drop += dz
        else: climb -= dz
        if gr < -0.01: up += step
        elif gr < 0.04: flat += step
    wn = max(1, int(round(75 / step))) if step else 1
    for i in range(0, n - wn + 1): mg = max(mg, (el[i] - el[i + wn]) / (wn * step))
    if n < wn: mg = (el[0] - el[-1]) / L if L else 0
    return L, drop, climb, flat, up, mg
def enc(pts):
    o = []
    for p in pts:
        la, lo = ll(p); o += [round(la * 1e5), round(lo * 1e5)]
    return o
# Seats per chair or cabin, people an hour and the ride's minutes, from the lift's own OpenStreetMap way where the
# Overpass reply has it (OpenSkiData's ids are OSM's: "w231454637"). Most lifts have none of these; they're left out.
def _int(v):
    try: return int(round(float(str(v).replace(',', '.').split()[0])))
    except (ValueError, IndexError): return 0
def _secs(v):
    v = str(v or '').strip()
    try:
        if ':' in v: m, s = v.split(':')[:2]; return int(m) * 60 + int(s)
        return int(round(float(v.replace(',', '.')) * 60)) if v else 0
    except ValueError: return 0
lift_tags = {}
for el in (json.load(open(args.osm))['elements'] if args.osm else []):
    if el.get('type') == 'way' and 'aerialway' in el.get('tags', {}): lift_tags[f"w{el['id']}"] = el['tags']
def lift_facts(w):
    t = lift_tags.get(w['id'], {})
    oc, cap, dur = _int(t.get('aerialway:occupancy')), _int(t.get('aerialway:capacity')), _secs(t.get('aerialway:duration'))
    return {k: v for k, v in (('oc', oc if 0 < oc <= 200 else 0), ('cap', cap if 0 < cap <= 20000 else 0), ('dur', dur if 0 < dur <= 3600 else 0)) if v}
edges = []
for w in ways:
    if w['lift']:
        L = sum(dist(w['pts'][i], w['pts'][i + 1]) for i in range(len(w['pts']) - 1))
        edges.append(dict(a=nid(w['pts'][0]), b=nid(w['pts'][-1]), t='l', n=w['name'], lt=w['lt'], len=round(L), rise=round(ele(w['pts'][-1]) - ele(w['pts'][0])), bi=1 if w['bidir'] else 0, pts=enc(w['pts']), **lift_facts(w)))
    else:
        cur = [w['pts'][0]]
        for p in w['pts'][1:]:
            cur.append(p)
            if cnt[key(p)] >= 2:
                L, drop, climb, flat, up, mg = stats(cur)
                if L > 0.5: edges.append(dict(a=nid(cur[0]), b=nid(cur[-1]), t='p', n=w['name'], d=w['d'], len=round(L), drop=round(drop), climb=round(climb), flat=round(flat), up=round(up), mg=round(mg * 100), pts=enc(cur)))
                cur = [p]
for (ka, kb), (a, b) in conns.items():
    edges.append(dict(a=nid(a), b=nid(b), t='c', len=round(dist(a, b)), rise=round(ele(b) - ele(a))))

# Keep every group of pistes and lifts big enough to ski: an area can be several unlinked sectors.
adj = collections.defaultdict(set)
for e in edges: adj[e['a']].add(e['b']); adj[e['b']].add(e['a'])
comp = {}
for start in range(len(npos)):
    if start in comp: continue
    comp[start] = start; st = [start]
    while st:
        u = st.pop()
        for v in adj[u]:
            if v not in comp: comp[v] = start; st.append(v)
size = collections.Counter(comp[e['a']] for e in edges if e['t'] != 'c')
lifted = {comp[e['a']] for e in edges if e['t'] == 'l' and e['rise'] >= 100}
keep = {c for c, n in size.items() if n >= 8 and c in lifted}
remap = {}; nout = []
for i in range(len(npos)):
    if comp[i] in keep:
        remap[i] = len(nout); la, lo = ll(npos[i]); nout.append([round(la, 5), round(lo, 5), round(ele(npos[i]))])
eout = [dict(e, a=remap[e['a']], b=remap[e['b']]) for e in edges if e['a'] in remap and e['b'] in remap]
print('sectors kept', len(keep), 'nodes', len(nout), 'edges', collections.Counter(e['t'] for e in eout))
print('lifts with seats, capacity, ride time', [sum(1 for e in eout if e['t'] == 'l' and k in e) for k in ('oc', 'cap', 'dur')], 'of', sum(1 for e in eout if e['t'] == 'l'))
print('piste km by colour', {d: round(sum(e['len'] for e in eout if e['t'] == 'p' and e['d'] == d) / 1000) for d in range(5)})

# ---- places to start from and to stop at -------------------------------------------------------
def sector(lat, lon):
    return min(AREA['sectors'], key=lambda s: math.hypot((s['lon'] - lon) * KX, (s['lat'] - lat) * KY))['name']
def nearest_node(lat, lon):
    p = xy(lat, lon); best = min(range(len(nout)), key=lambda i: dist(xy(nout[i][0], nout[i][1]), p))
    return best, dist(xy(nout[best][0], nout[best][1]), p)
places = []; used = set()
def place(name, node):
    if node in used or any(p['n'] == name for p in places): return
    used.add(node); places.append(dict(z=sector(nout[node][0], nout[node][1]), n=name, node=node))
osm = json.load(open(args.osm))['elements'] if args.osm else []
def centre(el): return (el['lat'], el['lon']) if 'lat' in el else (el['center']['lat'], el['center']['lon']) if 'center' in el else None
for el in osm:
    tags = el.get('tags', {}); c = centre(el)
    # Towns and villages only: hamlets are too many and too little known to be useful starting points.
    if c and tags.get('place') in ('town', 'village') and tags.get('name') and inside(*c):
        node, away = nearest_node(*c)
        if away <= 800: place(tags['name'], node)
# The top and bottom of each big lift, so every sector has somewhere to start and somewhere to aim for. "Big" is
# 250 m of rise, or in low fells (Levi, Ruka: 200 to 300 m from bottom to top) the bigger lifts of the area.
BIG = min(250, 0.6 * max([e['rise'] for e in eout if e['t'] == 'l' and e['n']] or [250]))
per_sector = collections.Counter(); done = set()
# A small area with few villages and few big lifts (Feldberg, Font-Romeu, Planneralm) would have too few places to
# choose from: then smaller lifts count too, a step at a time, until there are eight or every named lift is in.
for big in (BIG, 150, 100, 50, 0):
    if big < BIG and len(places) >= 8: break
    for e in sorted((e for e in eout if e['t'] == 'l' and e['n'] and e['rise'] >= big), key=lambda e: -e['rise']):
        if id(e) in done: continue
        z = sector(nout[e['a']][0], nout[e['a']][1])
        if per_sector[z] >= 5 and big == BIG: continue
        per_sector[z] += 1; done.add(id(e))
        place(f"{e['n']} (bottom)", e['a']); place(f"{e['n']} (top)", e['b'])
        if big < BIG and len(places) >= 8: break
# And every sector somewhere to start: its biggest named lift, if none of its lifts made it in.
for s in AREA['sectors']:
    if any(p['z'] == s['name'] for p in places): continue
    mine = [e for e in eout if e['t'] == 'l' and e['n'] and sector(nout[e['a']][0], nout[e['a']][1]) == s['name']]
    if mine:
        e = max(mine, key=lambda e: e['rise']); place(f"{e['n']} (bottom)", e['a']); place(f"{e['n']} (top)", e['b'])
order = [s['name'] for s in AREA['sectors']]
places.sort(key=lambda p: (order.index(p['z']), '(top)' in p['n'], p['n']))
print('places', len(places), collections.Counter(p['z'] for p in places))

KINDS = {'restaurant': 'restaurant', 'fast_food': 'snack', 'cafe': 'cafe', 'bar': 'bar', 'pub': 'bar'}
stops = []; seen_stop = set()
for el in osm:
    tags = el.get('tags', {}); c = centre(el); name = (tags.get('name') or '').strip()
    kind = 'hut' if tags.get('tourism') == 'alpine_hut' else KINDS.get(tags.get('amenity'))
    if not (c and name and kind and inside(*c)): continue
    node, away = nearest_node(*c)
    k = (name, round(c[0], 3), round(c[1], 3))
    if away <= 150 and k not in seen_stop:
        seen_stop.add(k); stops.append({'n': name, 'k': kind, 'lat': round(c[0], 5), 'lon': round(c[1], 5)})
# Hotels and other places to stay, further out: people walk from their hotel to the first lift (see add_lodging.py).
# They go in their own file, lodging.json, not stops.json: app versions before hotels read every entry of stops.json
# as a place to eat, so a hotel there would be offered for lunch.
hotels = lodging_stops(osm, nout, (SOUTH, WEST, NORTH, EAST))
print('stops', len(stops), 'hotels', len(hotels))

# ---- the relief picture, laid out in Web Mercator like the map itself -------------------------
def merc(lat): return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
W = min(900, max(300, round((EAST - WEST) * KX / 30)))
H = round(W * (merc(NORTH) - merc(SOUTH)) / math.radians(EAST - WEST))
lats = [math.degrees(2 * math.atan(math.exp(merc(NORTH) - (r + 0.5) / H * (merc(NORTH) - merc(SOUTH)))) - math.pi / 2) for r in range(H)]
lons = [WEST + (c + 0.5) / W * (EAST - WEST) for c in range(W)]
z = np.array([[ele_ll(la, lo) for lo in lons] for la in lats], dtype=np.float32)
cell = (EAST - WEST) * KX / W
gy, gx = np.gradient(z, cell)
slope = np.arctan(np.hypot(gx, gy)); aspect = np.arctan2(gy, -gx)
az, alt = math.radians(315), math.radians(45)
hs = np.clip(np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - math.pi / 2 - aspect), 0, 1)
t = np.clip((z - 600) / 2600, 0, 1)[..., None]
base = np.array([214, 222, 210], np.float32) * (1 - t) + np.array([246, 249, 252], np.float32) * t
img = np.clip(base * (0.55 + 0.55 * hs)[..., None], 0, 255).astype(np.uint8)

# ---- write it out --------------------------------------------------------------------------------
os.makedirs(args.out, exist_ok=True)
Image.fromarray(img).save(os.path.join(args.out, 'relief.jpg'), quality=72)
json.dump(dict(nodes=nout, edges=eout, places=places), open(os.path.join(args.out, 'graph.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(stops, open(os.path.join(args.out, 'stops.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(hotels, open(os.path.join(args.out, 'lodging.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
# The route the area opens with: the two places named in areas.json, else up the biggest lift.
big = sorted((e for e in eout if e['t'] == 'l'), key=lambda e: -e['rise'])[0]
by_name = {p['n']: p['node'] for p in places}
first = AREA.get('first', {})
meta = dict(id=args.area, name=AREA['name'], south=SOUTH, west=WEST, north=NORTH, east=EAST, w=W, h=H, feeds=AREA['feeds'],
            **({'zone': AREA['zone']} if AREA.get('zone') else {}),
            **({'rescue': AREA['rescue']} if AREA.get('rescue') else {}),
            **{'from': by_name.get(first.get('from'), big['a']), 'to': by_name.get(first.get('to'), big['b'])})
json.dump(meta, open(os.path.join(args.out, 'meta.json'), 'w'), ensure_ascii=False, indent=1)
print('wrote', args.out, 'relief', W, 'x', H, 'bytes', {f: os.path.getsize(os.path.join(args.out, f)) for f in os.listdir(args.out)})
