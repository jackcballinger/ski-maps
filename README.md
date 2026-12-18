# Ski maps

The detailed background maps the Ski app downloads, one per ski area: shaded relief, contour
lines, woods, glaciers, water, buildings, roads and railways, drawn as a winter map.

The app has a simple map of every area built in. When someone chooses an area it offers this
detailed one as a download, fetched from this repository's `maps` release:

    https://github.com/jackcballinger/ski-maps/releases/download/maps/index.json
    https://github.com/jackcballinger/ski-maps/releases/download/maps/<area id>.zip

## What's here

- `areas/<id>.json`: an area's name, its box, and the size of the app's map of it. The tiles are
  drawn in those same map coordinates, so the two must match the app's `meta.json` for the area.
- `tools/basemap_inputs.py`: cuts the raw elevation and OpenStreetMap data down to the area.
- `tools/build_basemap.py`: draws the tiles, four levels from the whole area down to about 3.5 m a pixel.
- `.github/workflows/build.yml`: fetches the data, draws every area and publishes the result.

## Building

Run the **Build maps** workflow (Actions tab), or push a change to `areas/` or `tools/`. To add an
area, add its file to `areas/` (copied from the app's `meta.json`) and run the workflow.

## Where the data comes from

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the
  Open Database Licence. The maps are a produced work of it.
- Elevation: SRTM (NASA), from the Terrain Tiles open data set on AWS.

Nothing here is private: there are no accounts, addresses or keys in this repository.
