#!/usr/bin/env bash
# Fetches the Build maps Overpass query for areas from this machine and leaves each reply on the map-inputs
# release as <id>-overpass.json.gz, for when Overpass refuses GitHub's runners. One area at a time, with pauses.
#
#   tools/fetch_osm.sh <id> [<id> ...]      (needs gh, logged in, and curl, gzip, python3 or python)
set -uo pipefail
PY=python3; "$PY" -c 1 2>/dev/null || PY=python
cd "$(dirname "$0")/.."
mkdir -p .osm-fetch
for AREA in "$@"; do
  BBOX=$("$PY" -c "import json,sys; a=json.load(open(sys.argv[1])); print(f\"{a['south']},{a['west']},{a['north']},{a['east']}\")" "areas/$AREA.json") || continue
  Q=$(sed -n 's/^  Q="\(.*\)"$/\1/p' tools/build_one_map.sh | sed 's/\\"/"/g; s/\$BBOX/'"$BBOX"'/g')
  ok=""
  for try in 1 2 3 4 5; do
    curl -sS -m 420 -A "ski-maps builder (github.com/jackcballinger/ski-maps)" --data-urlencode "data=$Q" https://overpass-api.de/api/interpreter -o .osm-fetch/osm.json
    if head -c 2000 .osm-fetch/osm.json | grep -q '"elements"' && ! head -c 2000 .osm-fetch/osm.json | grep -q '"remark"' && tail -c 50 .osm-fetch/osm.json | grep -q '\]' && ! tail -c 2000 .osm-fetch/osm.json | grep -q '"remark"'; then ok=1; break; fi
    echo "$AREA: no data (try $try): $(head -c 200 .osm-fetch/osm.json)"; sleep $((try * 60))
  done
  [ -n "$ok" ] || { echo "$AREA: FAILED"; continue; }
  gzip -f .osm-fetch/osm.json && mv .osm-fetch/osm.json.gz ".osm-fetch/$AREA-overpass.json.gz"
  gh release upload map-inputs ".osm-fetch/$AREA-overpass.json.gz" --clobber && echo "$AREA: $(wc -c < ".osm-fetch/$AREA-overpass.json.gz") bytes uploaded"
  sleep 30
done
rm -rf .osm-fetch
