"""Hotels and other places to stay (entries of kind "hotel" in lodging.json), for an area that is already built.

    add_lodging.py <area dir> [--osm overpass.json] [--dry-run]

<area dir> holds the area's meta.json, graph.json and stops.json (the app's areas/<id>). The lodging in the area's
box comes from one small Overpass query (or --osm, a reply saved earlier); the hotels are written to lodging.json, replacing
what was there (and any "hotel" entry an earlier version put in stops.json is removed), so running it again gives the same files. Graph and relief are left alone.

Kept: tourism=hotel, hostel, guest_house, apartment or motel with a name, within LODGING_M of a node of the graph.
Never tourism=chalet: in OpenStreetMap that is mostly someone's holiday home. Each entry carries "d", its distance in
metres from the nearest node, since people walk from their hotel to the first lift.

build_area.py uses LODGING_QUERY and lodging_stops() too, so new builds include lodging the same way.
"""
import datetime, json, math, os, sys, time, urllib.parse, urllib.request

LODGING_M = 600
TOURISM = ('hotel', 'hostel', 'guest_house', 'apartment', 'motel')
# Overpass union members for a box "s,w,n,e"; build-area.yml's Places query includes the same.
LODGING_QUERY = 'nwr["tourism"~"^(' + '|'.join(TOURISM) + ')$"]["name"]({bbox});'
HOSTS = ('https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter')


def _centre(el):
    if 'lat' in el: return el['lat'], el['lon']
    if 'center' in el: return el['center']['lat'], el['center']['lon']
    return None


def lodging_stops(elements, nodes, box):
    """Hotel stops from Overpass [elements], for a graph whose [nodes] are [lat, lon, ...] lists, inside [box] (s, w, n, e)."""
    s, w, n, e = box
    kx = math.cos(math.radians((s + n) / 2)) * 111320; ky = 110540
    pts = [(nd[1] * kx, nd[0] * ky) for nd in nodes]
    out, seen = [], set()
    for el in elements:
        tags = el.get('tags', {}); c = _centre(el); name = (tags.get('name') or '').strip()
        if not (c and name and tags.get('tourism') in TOURISM and s <= c[0] <= n and w <= c[1] <= e): continue
        k = (name, round(c[0], 3), round(c[1], 3))
        if k in seen: continue
        x, y = c[1] * kx, c[0] * ky
        d = min(math.hypot(px - x, py - y) for px, py in pts)
        if d <= LODGING_M:
            seen.add(k); out.append({'n': name, 'k': 'hotel', 'lat': round(c[0], 5), 'lon': round(c[1], 5), 'd': round(d)})
    out.sort(key=lambda h: h['n'])
    return out


def fetch(box, log=print):
    """The Overpass reply for lodging in [box], waiting out busy servers (8 rounds, as build-area.yml does)."""
    q = '[out:json][timeout:120];(' + LODGING_QUERY.format(bbox=','.join(str(v) for v in box)) + ');out center tags;'
    data = urllib.parse.urlencode({'data': q}).encode()
    for rnd in range(1, 9):
        for host in HOSTS:
            try:
                req = urllib.request.Request(host, data=data, headers={'User-Agent': 'ski area builder'})
                with urllib.request.urlopen(req, timeout=180) as r: d = json.load(r)
            except Exception as ex:
                log(f'{host}: {ex} (round {rnd})'); continue
            base = d.get('osm3s', {}).get('timestamp_osm_base', '')
            if base and (datetime.datetime.now(datetime.timezone.utc) - datetime.datetime.fromisoformat(base.replace('Z', '+00:00'))).days > 30:
                log(f'{host}: stale data from {base}'); continue
            if 'remark' in d and 'error' in d['remark'].lower():
                log(f'{host}: {d["remark"]}'); continue
            # An area can truly have no lodging, so an empty reply with fresh data counts.
            return d
        time.sleep(rnd * 60)
    sys.exit('No Overpass server answered with lodging. Try again later.')


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('dir'); ap.add_argument('--osm'); ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    meta = json.load(open(os.path.join(a.dir, 'meta.json'), encoding='utf-8'))
    box = (meta['south'], meta['west'], meta['north'], meta['east'])
    nodes = json.load(open(os.path.join(a.dir, 'graph.json'), encoding='utf-8'))['nodes']
    osm = json.load(open(a.osm, encoding='utf-8')) if a.osm else fetch(box)
    hotels = lodging_stops(osm.get('elements', []), nodes, box)
    # Hotels live in lodging.json, never stops.json: app versions before hotels read every stop as a place to eat.
    # Any hotel an earlier run put in stops.json is taken back out.
    spath = os.path.join(a.dir, 'stops.json')
    stops = json.load(open(spath, encoding='utf-8'))
    food = [x for x in stops if x.get('k') != 'hotel']
    print(f"{meta['id']}: {len(hotels)} hotels within {LODGING_M} m (of {len(osm.get('elements', []))} lodging elements)")
    if a.dry_run:
        for h in hotels: print(' ', h)
        return
    if len(food) != len(stops):
        with open(spath, 'w', encoding='utf-8') as f:
            json.dump(food, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(a.dir, 'lodging.json'), 'w', encoding='utf-8') as f:
        json.dump(hotels, f, ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
