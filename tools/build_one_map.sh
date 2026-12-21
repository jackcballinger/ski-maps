#!/usr/bin/env bash
# Builds one area's detailed map and publishes it on the "maps" release, merging it into index.json there.
#
#   tools/build_one_map.sh <area id> <version>
#
# Run by .github/workflows/build.yml, one area at a time, with GH_TOKEN set and the "maps" and "map-inputs"
# releases in place. REFRESH=true fetches the inputs afresh; AGENT is the User-Agent for Overpass.
#
# Inputs: an area with inputs/<id>/ in git (the eight original areas) uses those, and a refresh rewrites them
# there for the workflow to commit. Any other area keeps its inputs on the "map-inputs" release as
# <id>-dem.npz and <id>-osm.json.gz: fetched from there when present, otherwise from SRTM and Overpass and
# uploaded there straight away, so the servers are asked once per area.
set -euo pipefail
AREA="$1"; VERSION="$2"
# Everything for one area goes under /tmp/work, cleared before and after.
rm -rf /tmp/work; mkdir -p /tmp/work /tmp/packs
REFRESH="${REFRESH:-false}"
AGENT="${AGENT:-ski-maps builder}"
FILE="areas/$AREA.json"
[ -f "$FILE" ] || { echo "no $FILE"; exit 1; }

if [ -d "inputs/$AREA" ]; then
  IN="inputs/$AREA"; KEPT=git
else
  IN=/tmp/work/in; KEPT=release
  mkdir -p /tmp/work/in /tmp/work/dl
  if [ "$REFRESH" != "true" ]; then
    gh release download map-inputs -p "$AREA-dem.npz" -p "$AREA-osm.json.gz" -D /tmp/work/dl --clobber 2>/dev/null || true
    if [ -s "/tmp/work/dl/$AREA-dem.npz" ] && [ -s "/tmp/work/dl/$AREA-osm.json.gz" ]; then
      mv "/tmp/work/dl/$AREA-dem.npz" "$IN/dem.npz"
      mv "/tmp/work/dl/$AREA-osm.json.gz" "$IN/osm.json.gz"
      echo "inputs from the map-inputs release"
    fi
  fi
fi

if [ ! -f "$IN/dem.npz" ] || [ ! -f "$IN/osm.json.gz" ] || [ "$REFRESH" = "true" ]; then
  eval "$(python3 - "$FILE" <<'PY'
import json, math, sys
a = json.load(open(sys.argv[1])); s, w, n, e = a["south"], a["west"], a["north"], a["east"]
m = 0.02
tiles = [f"{'N' if la >= 0 else 'S'}{abs(la):02d}/{'N' if la >= 0 else 'S'}{abs(la):02d}{'E' if lo >= 0 else 'W'}{abs(lo):03d}"
         for la in range(math.floor(s - m), math.floor(n + m) + 1) for lo in range(math.floor(w - m), math.floor(e + m) + 1)]
print(f'DEM="{" ".join(tiles)}"')
print(f'BBOX="{s},{w},{n},{e}"')
PY
  )"
  DEMDIR=/tmp/work/dem; mkdir -p "$DEMDIR"
  # Elevation: SRTM tiles from the Terrain Tiles open data set on AWS.
  for t in $DEM; do
    curl -fsSL --retry 3 "https://s3.amazonaws.com/elevation-tiles-prod/skadi/$t.hgt.gz" | gunzip > "$DEMDIR/$(basename "$t").hgt"
  done
  # The ground: OpenStreetMap, through Overpass, in one query. The public servers are often busy, so this
  # waits them out for up to about 40 minutes (eight rounds, waiting longer after each) rather than failing.
  # A reply only counts if it has elements and fresh data (one mirror has answered with empty, months-old data).
  Q="[out:json][timeout:300][maxsize:536870912];(way[\"natural\"~\"^(wood|glacier|water|scree|bare_rock)$\"]($BBOX);relation[\"natural\"~\"^(wood|glacier|water)$\"]($BBOX);way[\"landuse\"=\"forest\"]($BBOX);relation[\"landuse\"=\"forest\"]($BBOX);way[\"waterway\"~\"^(river|stream)$\"]($BBOX);way[\"building\"]($BBOX);way[\"highway\"~\"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential)$\"]($BBOX);way[\"railway\"~\"^(rail|narrow_gauge|funicular)$\"]($BBOX);node[\"natural\"~\"^(peak|saddle)$\"][\"name\"]($BBOX););out geom;"
  OSM=/tmp/work/osm.json
  ok=""
  # overpass-api.de sometimes refuses GitHub's runners outright while answering elsewhere, and the mirrors have
  # been down. Then the same query's reply, fetched from another machine (tools/fetch_osm.sh), may wait on the
  # map-inputs release as <id>-overpass.json.gz; it is used once and then the cut-down inputs replace it.
  if gh release download map-inputs -p "$AREA-overpass.json.gz" -O /tmp/work/osm.json.gz --clobber 2>/dev/null && gunzip -f /tmp/work/osm.json.gz; then
    if python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert d.get('elements') and not d.get('remark')" "$OSM"; then
      ok=1; echo "OpenStreetMap data from the map-inputs release"
    fi
  fi
  for round in 1 2 3 4 5 6 7 8; do
    [ -n "$ok" ] && break
    for host in https://overpass-api.de/api/interpreter https://overpass.private.coffee/api/interpreter https://overpass.kumi.systems/api/interpreter; do
      rm -f /tmp/work/osm.json
      code=$(curl -sS --retry 2 --retry-delay 15 -m 420 -A "$AGENT" --data-urlencode "data=$Q" "$host" -o "$OSM" -w '%{http_code}' || echo "no connection")
      if python3 - "$OSM" <<'PY'
import datetime, json, sys
try: d = json.load(open(sys.argv[1]))
except Exception: sys.exit(1)
base = d.get('osm3s', {}).get('timestamp_osm_base', '')
if not d.get('elements'): print('no elements', d.get('remark', '')); sys.exit(1)
if d.get('remark'): print('incomplete:', d['remark']); sys.exit(1)
if base and (datetime.datetime.now(datetime.timezone.utc) - datetime.datetime.fromisoformat(base.replace('Z', '+00:00'))).days > 30:
    print('stale data from', base); sys.exit(1)
print(len(d['elements']), 'elements, data from', base)
PY
      then ok=1; break 2; fi
      echo "::warning::$host did not answer with data for $AREA (round $round, HTTP $code)"
      head -c 300 "$OSM" 2>/dev/null || true; echo
      sleep 20
    done
    sleep $((round * 60))
  done
  [ -n "$ok" ] || { echo "::error::No Overpass server answered for $AREA in about 40 minutes"; exit 1; }
  python3 tools/basemap_inputs.py "$AREA" --dem "$DEMDIR" --osm "$OSM" --out "$IN"
  rm -rf /tmp/work/dem /tmp/work/osm.json
  if [ "$KEPT" = release ]; then
    mkdir -p /tmp/work/up
    cp "$IN/dem.npz" "/tmp/work/up/$AREA-dem.npz"; cp "$IN/osm.json.gz" "/tmp/work/up/$AREA-osm.json.gz"
    gh release upload map-inputs "/tmp/work/up/$AREA-dem.npz" "/tmp/work/up/$AREA-osm.json.gz" --clobber
    gh release delete-asset map-inputs "$AREA-overpass.json.gz" -y 2>/dev/null || true
  fi
  # A pause between areas' queries, to be gentle with the servers.
  sleep 30
fi

MAP=/tmp/work/map
python3 tools/build_basemap.py "$AREA" --inputs "$IN" --out "$MAP" --version "$VERSION"
# Stored, not squeezed: the tiles are JPEGs already. The shapes are the exception, and squeeze well.
rm -f /tmp/packs/*.zip
(cd "$MAP" && zip -q -r -0 "/tmp/packs/$AREA.zip" . -x shapes.bin && if [ -f shapes.bin ]; then zip -q -9 "/tmp/packs/$AREA.zip" shapes.bin; fi)
rm -rf /tmp/work/map
gh release upload maps "/tmp/packs/$AREA.zip" --clobber

# Merge this area into the release's index.json, read afresh so other runs' areas stay.
rm -f /tmp/packs/index.json
# A failed download must not be mistaken for an empty index, which would drop every other area from it.
if gh release view maps --json assets -q '.assets[].name' | grep -qx index.json; then
  gh release download maps -p index.json -D /tmp/packs --clobber || gh release download maps -p index.json -D /tmp/packs --clobber
else
  echo '{}' > /tmp/packs/index.json
fi
python3 - "$AREA" "$FILE" "$VERSION" <<'PY'
import json, os, sys
area, file, version = sys.argv[1:4]
idx = json.load(open("/tmp/packs/index.json"))
idx[area] = dict(name=json.load(open(file))["name"], version=int(version), bytes=os.path.getsize(f"/tmp/packs/{area}.zip"))
json.dump(dict(sorted(idx.items())), open("/tmp/packs/index.json", "w"), ensure_ascii=False, indent=1)
print(area, idx[area], len(idx), "areas in the index")
PY
gh release upload maps /tmp/packs/index.json --clobber
ls -la /tmp/packs
rm -rf /tmp/work; rm -f /tmp/packs/*.zip
