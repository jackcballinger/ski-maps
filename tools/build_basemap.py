"""Draws an area's background map as a pyramid of picture tiles: shaded relief, contour lines,
woods, rock, glaciers, water, buildings, roads and railways. A winter map: the ground is snow.

    build_basemap.py <area id> --inputs <dir with dem.npz and osm.json.gz> --out <dir>
                     [--levels 4] [--version n] [--only x0,y0,x1,y1 --level n]

The tiles use the app's own map coordinates (the w by h in areas/<id>.json, Web Mercator), doubled at each
level: level 0 is one app pixel per tile pixel, level 3 is eight. Names are left to the app, which
draws them sharp at any zoom, so the tiles carry no text. Writes tiles/<level>/<col>_<row>.jpg,
peaks.json and pack.json, and for the closest zooms, where a picture would only blur, shapes.bin (the
same ground as points for the app to draw) and shade/<col>_<row>.webp (the relief shading alone). --only draws a single window of one level to a PNG, for looking at.
"""
import argparse, gzip, json, math, os
import numpy as np, cv2, cairocffi as cairo

ap = argparse.ArgumentParser()
ap.add_argument('area'); ap.add_argument('--inputs', required=True); ap.add_argument('--out', required=True)
ap.add_argument('--version', type=int, default=0)
ap.add_argument('--levels', type=int, default=4); ap.add_argument('--only'); ap.add_argument('--level', type=int, default=3)
ap.add_argument('--quality', type=int, default=82)
args = ap.parse_args()
META = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'areas', args.area + '.json')))
SOUTH, WEST, NORTH, EAST, W0, H0 = META['south'], META['west'], META['north'], META['east'], META['w'], META['h']
TILE = 512

def merc(lat): return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
MN, MS = merc(NORTH), merc(SOUTH)
def px(lon, lat): return ((lon - WEST) / (EAST - WEST) * W0, (MN - merc(lat)) / (MN - MS) * H0)      # level-0 pixels
M_PER_PX0 = (EAST - WEST) * math.cos(math.radians((SOUTH + NORTH) / 2)) * 111320 / W0

# ---- elevation --------------------------------------------------------------------------------
d = np.load(os.path.join(args.inputs, 'dem.npz'))
Z = d['z'].astype(np.float32)
DN, DS, DW, DE = float(d['north']), float(d['south']), float(d['west']), float(d['east'])
Z = cv2.GaussianBlur(Z, (0, 0), 0.8)          # takes the stair-steps out of whole-metre heights
CELL = (DN - DS) * 110540 / (Z.shape[0] - 1)  # metres between its points

def heights(x0, y0, n, f, pad):
    """Heights over an n by n window of level-f pixels whose corner is (x0, y0), with a margin."""
    xs = (np.arange(-pad, n + pad, dtype=np.float32) + x0 + 0.5) / f
    ys = (np.arange(-pad, n + pad, dtype=np.float32) + y0 + 0.5) / f
    lon = WEST + xs / W0 * (EAST - WEST)
    lat = np.degrees(2 * np.arctan(np.exp(MN - ys / H0 * (MN - MS))) - math.pi / 2)
    cx = ((lon - DW) / (DE - DW) * (Z.shape[1] - 1)).astype(np.float32)
    cy = ((DN - lat) / (DN - DS) * (Z.shape[0] - 1)).astype(np.float32)
    mx, my = np.meshgrid(cx, cy)
    return cv2.remap(Z, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

# ---- the ground, from OpenStreetMap -------------------------------------------------------------
osm = json.load(gzip.open(os.path.join(args.inputs, 'osm.json.gz'), 'rt', encoding='utf-8'))
def to_px(ring): return np.array([px(lo, la) for lo, la in ring], dtype=np.float64)
FEATS = []
for ft in osm['features']:
    if 'o' in ft:
        outer = [to_px(r) for r in ft['o']]; inner = [to_px(r) for r in ft.get('i', [])]
        allp = np.vstack(outer)
        FEATS.append((ft['k'], outer, inner, allp.min(0), allp.max(0)))
    else:
        line = to_px(ft['l'])
        FEATS.append((ft['k'], [line], None, line.min(0), line.max(0)))
ORDER = {k: i for i, k in enumerate(['rock', 'wood', 'glacier', 'water', 'stream', 'river', 'rail', 'road3', 'road2', 'road1', 'building'])}
FEATS.sort(key=lambda f: ORDER[f[0]])

SNOW = (244, 246, 249)
FILL = dict(wood=(208, 223, 207), rock=(234, 232, 229), glacier=(224, 237, 249), water=(166, 203, 232), building=(170, 162, 154))
def rgb(c): return (c[0] / 255, c[1] / 255, c[2] / 255)

def ground(x0, y0, n, f):
    """Everything flat: areas, then lines. Returns (colour picture, picture of what sits on top of the shading)."""
    under = cairo.ImageSurface(cairo.FORMAT_RGB24, n, n); a = cairo.Context(under)
    over = cairo.ImageSurface(cairo.FORMAT_ARGB32, n, n); b = cairo.Context(over)
    a.set_source_rgb(*rgb(SNOW)); a.paint()
    for c in (a, b):
        c.translate(-x0, -y0); c.scale(f, f); c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_cap(cairo.LINE_CAP_ROUND)
    lo = np.array([x0 / f, y0 / f]) - 4; hi = np.array([(x0 + n) / f, (y0 + n) / f]) + 4
    m = M_PER_PX0 / f                       # metres per pixel at this level
    def path(c, pts, close):
        c.move_to(*pts[0])
        for p in pts[1:]: c.line_to(*p)
        if close: c.close_path()
    for k, outer, inner, bmin, bmax in FEATS:
        if (bmax < lo).any() or (bmin > hi).any(): continue
        if inner is not None:                                   # an area
            if k == 'building' and m > 7: continue                # too small to see
            c = b if k == 'building' else a
            c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD)
            for r in outer: path(c, r, True)
            for r in inner: path(c, r, True)
            c.set_source_rgb(*rgb(FILL[k])); c.fill()
        else:
            line = outer[0]
            def stroke(c, col, metres, least, alpha=1.0, dash=None):
                path(c, line, False)
                c.set_source_rgba(*rgb(col), alpha); c.set_line_width(max(least, metres / m) / f)
                c.set_dash([x / f for x in dash] if dash else []); c.stroke()
            if k == 'stream':
                if m < 14: stroke(a, (150, 192, 226), 3, 1.0)
            elif k == 'river': stroke(a, (150, 192, 226), 10, 1.6)
            elif k == 'rail':
                stroke(b, (96, 96, 104), 3, 1.4); stroke(b, (255, 255, 255), 1.6, 0.7, dash=[6, 6])
            elif k == 'road3':
                if m < 14: stroke(b, (196, 197, 204), 6.5, 1.8); stroke(b, (255, 255, 255), 4.5, 1.0)
            elif k == 'road2': stroke(b, (186, 186, 192), 9, 2.2); stroke(b, (255, 255, 255), 7, 1.4)
            elif k == 'road1': stroke(b, (170, 170, 178), 12, 2.8); stroke(b, (255, 248, 226), 10, 2.0)
    u = np.ndarray((n, n, 4), np.uint8, under.get_data())[:, :, 2::-1].astype(np.float32)     # BGRX -> RGB
    o = np.ndarray((n, n, 4), np.uint8, over.get_data()).astype(np.float32)
    return u, o

def draw(x0, y0, n, f):
    m = M_PER_PX0 / f
    # The elevation grid is far coarser than the finest tiles. Stretched up it shows its own cells
    # as ripples, so it is smoothed over about one of its cells before the slopes are read from it.
    sigma = max(0.0, CELL / m * 0.55)
    pad = int(3 * sigma) + 2
    z = heights(x0, y0, n, f, pad)
    if sigma > 0.6: z = cv2.GaussianBlur(z, (0, 0), sigma)
    gy, gx = np.gradient(z, m)
    slope = np.hypot(gx, gy)
    # Shading from the north-west, with a little from the west and north so no slope goes flat grey.
    def lit(az):
        a = math.radians(az); alt = math.radians(45)
        nx, ny, nz = -gx, gy, 1.0
        norm = np.sqrt(nx * nx + ny * ny + 1.0)
        return (math.sin(a) * math.cos(alt) * nx + math.cos(a) * math.cos(alt) * ny + math.sin(alt) * nz) / norm
    hs = 0.6 * lit(315) + 0.2 * lit(270) + 0.2 * lit(0)
    flat = math.sin(math.radians(45))
    rel = (hs - flat)                                        # below zero in shadow, above in sun
    # Contours: how many pixels each pixel is from the nearest 20 m and 100 m line.
    def lines(step, width):
        t = z / step
        away = np.abs(t - np.round(t)) * step / np.maximum(slope, 1e-3) / m
        return np.clip(width / 2 + 0.5 - away, 0, 1)
    c20 = lines(20, 1.0) if m < 9 else 0
    c100 = lines(100, 1.5 if m < 9 else 1.0)
    z, rel, slope = z[pad:-pad, pad:-pad], rel[pad:-pad, pad:-pad], slope[pad:-pad, pad:-pad]
    if not np.isscalar(c20): c20 = c20[pad:-pad, pad:-pad]
    c100 = c100[pad:-pad, pad:-pad]
    under, over = ground(x0, y0, n, f)
    # Steep ground above the trees shows as rock even where nobody has mapped it.
    steep = np.clip((slope - 0.85) / 0.5, 0, 1)[..., None] * 0.6
    img = under * (1 - steep) + np.array([214, 210, 205], np.float32) * steep
    # Shadow is a cool blue-grey, sun a slight warm lift: how snow reads.
    shade = np.clip(-rel, 0, 1)[..., None]; sun = np.clip(rel, 0, 1)[..., None]
    img = img * (1 - 0.8 * shade) + np.array([118, 134, 160], np.float32) * (0.8 * shade)
    img = img + (255 - img) * (0.55 * sun)
    brown = np.array([150, 132, 118], np.float32)
    ca = np.clip(0.30 * c20 + 0.50 * c100, 0, 0.6)[..., None]
    img = img * (1 - ca) + brown * ca
    oa = over[:, :, 3:4] / 255.0
    img = img * (1 - oa) + over[:, :, 2::-1]                  # cairo's colours are already multiplied by alpha
    return np.clip(img, 0, 255).astype(np.uint8)


# ---- close up: shapes instead of pictures --------------------------------------------------------
# Past the finest tiles a picture only gets softer, so the app draws the ground itself from here:
# shapes.bin holds every area, line, building and contour as points, and shade/ holds the relief
# shading on its own, see-through, to lay over them.
KINDS = ['rock', 'wood', 'glacier', 'water', 'stream', 'river', 'rail', 'road3', 'road2', 'road1', 'building', 'contour20', 'contour100']
SHAPE_CELL = 16          # app map pixels to a side of each square of the index
SHADE_LEVEL = 1

def shade_tile(x0, y0, n, f):
    """The relief shading alone, as a see-through picture: what [draw] does to the ground's colour."""
    m = M_PER_PX0 / f
    sigma = max(0.0, CELL / m * 0.55); pad = int(3 * sigma) + 2
    z = heights(x0, y0, n, f, pad)
    if sigma > 0.6: z = cv2.GaussianBlur(z, (0, 0), sigma)
    gy, gx = np.gradient(z, m)
    slope = np.hypot(gx, gy)
    def lit(az):
        a = math.radians(az); alt = math.radians(45)
        nx, ny = -gx, gy
        return (math.sin(a) * math.cos(alt) * nx + math.cos(a) * math.cos(alt) * ny + math.sin(alt)) / np.sqrt(nx * nx + ny * ny + 1.0)
    rel = (0.6 * lit(315) + 0.2 * lit(270) + 0.2 * lit(0)) - math.sin(math.radians(45))
    rel, slope = rel[pad:-pad, pad:-pad], slope[pad:-pad, pad:-pad]
    # Three washes, one over the next: rock on steep ground, blue-grey in shadow, white in sun.
    col = np.zeros((n, n, 3), np.float32); alpha = np.zeros((n, n, 1), np.float32)
    for rgbv, a in (((214, 210, 205), np.clip((slope - 0.85) / 0.5, 0, 1) * 0.6), ((118, 134, 160), 0.8 * np.clip(-rel, 0, 1)), ((255, 255, 255), 0.55 * np.clip(rel, 0, 1))):
        a = a[..., None].astype(np.float32)
        col = np.array(rgbv, np.float32) * a + col * (1 - a); alpha = a + alpha * (1 - a)
    straight = col / np.maximum(alpha, 1e-4)
    return np.dstack([np.clip(straight, 0, 255), alpha * 255]).astype(np.uint8)          # RGBA

def contour_lines():
    """Every 20 m contour of the area as lines in app map pixels, each with whether it is a 100 m one."""
    import contourpy
    f = 4; m = M_PER_PX0 / f
    sigma = max(0.0, CELL / m * 0.55); pad = int(3 * sigma) + 2
    w, h = int(W0 * f), int(H0 * f)
    xs = (np.arange(-pad, w + pad, dtype=np.float32) + 0.5) / f; ys = (np.arange(-pad, h + pad, dtype=np.float32) + 0.5) / f
    lon = WEST + xs / W0 * (EAST - WEST)
    lat = np.degrees(2 * np.arctan(np.exp(MN - ys / H0 * (MN - MS))) - math.pi / 2)
    mx, my = np.meshgrid(((lon - DW) / (DE - DW) * (Z.shape[1] - 1)).astype(np.float32), ((DN - lat) / (DN - DS) * (Z.shape[0] - 1)).astype(np.float32))
    z = cv2.remap(Z, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    if sigma > 0.6: z = cv2.GaussianBlur(z, (0, 0), sigma)
    z = z[pad:-pad, pad:-pad]
    gen = contourpy.contour_generator(z=z, name='serial')
    out = []
    for level in range(int(math.ceil(z.min() / 20)) * 20, int(z.max()) + 1, 20):
        for line in gen.lines(level):
            if len(line) < 6: continue                                   # a speck
            pts = cv2.approxPolyDP(line.astype(np.float32).reshape(-1, 1, 2), 0.35, False).reshape(-1, 2)
            if len(pts) >= 2: out.append(('contour100' if level % 100 == 0 else 'contour20', (pts + 0.5) / f))
    return out

def write_shapes(path):
    import struct
    q = int(65535 // max(W0, H0))                      # units to an app map pixel: about half a metre
    cols, rows = math.ceil(W0 / SHAPE_CELL), math.ceil(H0 / SHAPE_CELL)
    cells = [bytearray() for _ in range(cols * rows)]; everywhere = bytearray(); count = 0; points = 0
    def pack(kind, rings):
        nonlocal points
        b = bytearray(struct.pack('<BB', KINDS.index(kind), len(rings)))
        for r in rings:
            u = np.clip(np.rint(np.asarray(r) * q), 0, 65535).astype('<u2')
            keep = np.ones(len(u), bool); keep[1:] = (u[1:] != u[:-1]).any(axis=1)          # drop points that landed on the one before
            u = u[keep]
            b += struct.pack('<H', len(u)) + u.tobytes(); points += len(u)
        return b
    def put(kind, rings, lo, hi):
        nonlocal count
        count += 1
        if ((hi - lo) > 2 * SHAPE_CELL).any(): everywhere.extend(pack(kind, rings)); return
        c = min(cols - 1, max(0, int((lo[0] + hi[0]) / 2 // SHAPE_CELL))); r = min(rows - 1, max(0, int((lo[1] + hi[1]) / 2 // SHAPE_CELL)))
        cells[r * cols + c].extend(pack(kind, rings))
    def pieces(line):
        """A line cut into runs no bigger than one square, so each can be found by where it is."""
        start = 0; lo = hi = line[0]
        for i in range(1, len(line)):
            lo2, hi2 = np.minimum(lo, line[i]), np.maximum(hi, line[i])
            if ((hi2 - lo2) > SHAPE_CELL).any() and i - start >= 2:
                yield line[start:i]; start = i - 1; lo2, hi2 = np.minimum(line[i - 1], line[i]), np.maximum(line[i - 1], line[i])
            lo, hi = lo2, hi2
        yield line[start:]
    edge = np.array([W0, H0], np.float64)
    for k, outer, inner, bmin, bmax in FEATS:
        if (bmax < 0).any() or (bmin > edge).any(): continue
        if inner is not None:
            rings = [r for r in outer + inner if len(r) >= 3][:255]
            if rings and all(len(r) < 65535 for r in rings): put(k, rings, bmin, bmax)
        else:
            for part in pieces(outer[0]): put(k, [part], part.min(0), part.max(0))
    for k, line in contour_lines():
        for part in pieces(line): put(k, [part], part.min(0), part.max(0))
    with open(path, 'wb') as fh:
        fh.write(b'PSH1' + struct.pack('<HHHH', q, SHAPE_CELL, cols, rows))
        at = 12 + 4 * (cols * rows + 2)
        for b in cells + [everywhere]: fh.write(struct.pack('<I', at)); at += len(b)
        fh.write(struct.pack('<I', at))
        for b in cells + [everywhere]: fh.write(b)
    return count, points, os.path.getsize(path)

os.makedirs(args.out, exist_ok=True)
if args.only:
    x0, y0, x1, y1 = [int(v) for v in args.only.split(',')]
    f = 2 ** args.level
    n = max(x1 - x0, y1 - y0)
    cv2.imwrite(os.path.join(args.out, f'window-{args.level}.png'), cv2.cvtColor(draw(x0, y0, n, f), cv2.COLOR_RGB2BGR)[: y1 - y0, : x1 - x0])
    raise SystemExit
total = 0; count = 0
levels = []
for level in range(args.levels):
    f = 2 ** level
    cols, rows = math.ceil(W0 * f / TILE), math.ceil(H0 * f / TILE)
    os.makedirs(os.path.join(args.out, 'tiles', str(level)), exist_ok=True)
    for r in range(rows):
        for c in range(cols):
            img = draw(c * TILE, r * TILE, TILE, f)
            p = os.path.join(args.out, 'tiles', str(level), f'{c}_{r}.jpg')
            cv2.imwrite(p, cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, args.quality])
            total += os.path.getsize(p); count += 1
    levels.append(dict(level=level, scale=f, cols=cols, rows=rows))
    print('level', level, cols, 'x', rows, 'so far', count, 'tiles', round(total / 1e6, 1), 'MB', flush=True)
peaks = []
for p in osm['peaks']:
    x, y = px(p['lon'], p['lat'])
    if 0 <= x <= W0 and 0 <= y <= H0: peaks.append(dict(n=p['n'], k=p['k'], e=p['e'], x=round(x, 1), y=round(y, 1)))
json.dump(peaks, open(os.path.join(args.out, 'peaks.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
f = 2 ** SHADE_LEVEL
scols, srows = math.ceil(W0 * f / TILE), math.ceil(H0 * f / TILE)
os.makedirs(os.path.join(args.out, 'shade'), exist_ok=True)
for r in range(srows):
    for c in range(scols):
        p = os.path.join(args.out, 'shade', f'{c}_{r}.webp')
        cv2.imwrite(p, cv2.cvtColor(shade_tile(c * TILE, r * TILE, TILE, f), cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 88])
        total += os.path.getsize(p)
n_shapes, n_points, n_bytes = write_shapes(os.path.join(args.out, 'shapes.bin'))
total += n_bytes
print('shapes', n_shapes, 'with', n_points, 'points,', round(n_bytes / 1e6, 1), 'MB; shade', scols, 'x', srows, flush=True)
json.dump(dict(area=args.area, version=args.version, tile=TILE, w=W0, h=H0, levels=levels, bytes=total,
               shapes=dict(file='shapes.bin', metres=M_PER_PX0), shade=dict(level=SHADE_LEVEL, scale=f, cols=scols, rows=srows),
               credit='Map data © OpenStreetMap contributors (ODbL). Elevation: SRTM, NASA.'),
          open(os.path.join(args.out, 'pack.json'), 'w'), indent=1)
print('wrote', count, 'tiles', round(total / 1e6, 1), 'MB', len(peaks), 'peaks')
