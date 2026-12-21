# Area builder

Builds the map files for one Pisteur ski area (`graph.json`, `stops.json`, `relief.jpg`, `meta.json`)
from open data. It runs here, in this public repository, so that building areas uses no Actions minutes from the app repository.

- `build_area.py`: the builder. This is the only copy. Change it here.
- `.github/workflows/build-area.yml`: runs it. It is given the area's id and its entry from the app's
  `tools/areas.json`, and saves the files as a run artifact named `area-<id>`. It commits nothing.
- The app repository's `tools/build_area_remote.py` starts the workflow, waits, downloads the files into
  the app's `areas/<id>` folder and commits them there.
- `add_lodging.py`: adds hotels (stops of kind `hotel`, named `tourism=hotel|hostel|guest_house|apartment|motel`
  within 600 m of the graph, never `tourism=chalet`) to an area that is already built, without rebuilding it:
  `python add_lodging.py <app>/areas/<id>`. One small Overpass query per area; old hotels are replaced, so it can be
  run again. `build_area.py` adds them the same way.

Data sources: OpenSkiData pistes and lifts, which the monkeysnow repository publishes cut into squares; SRTM
elevation from the Terrain Tiles open data set; and OpenStreetMap places and lift details through Overpass.
