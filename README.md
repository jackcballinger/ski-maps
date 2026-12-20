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
- `inputs/<id>/`: the elevation grid and the OpenStreetMap features for the area, cut down to
  what the drawing needs. Kept here so a rebuild doesn't depend on anyone else's server.
- `tools/basemap_inputs.py`: makes those from the raw elevation and OpenStreetMap data.
- `tools/build_basemap.py`: draws the tiles, four levels from the whole area down to about 3.5 m a pixel.
  Closer than that a picture only blurs, so it also writes `shapes.bin` (the same ground as points, for the
  app to draw sharp at any zoom) and `shade/` (the relief shading on its own, to lay over them).
- `.github/workflows/build.yml`: fetches the data, draws every area and publishes the result.

## Building

Run the **Build maps** workflow (Actions tab), or push a change to `areas/` or `tools/`. To add an
area, add its file to `areas/` (copied from the app's `meta.json`) and run the workflow: it
fetches the inputs for an area that has none. Tick "refresh" to fetch them all again.

## Areas and lift status

Two more releases serve the app:

- `areas`: ski areas beyond the ones built into the app, fetched when first opened. Published from
  the app's repository by its `tools/publish_areas.py` (`index.json` and `<area id>.zip`).
- `status`: today's lift status for areas open-piste doesn't cover, one file per resort
  (`liftie-<id>.json`, `pisteur-<id>.json`) in open-piste's shape, plus `status.json` saying how each
  went. Written every quarter of an hour by the **Lift status** workflow running `status/run.mjs`:
  - Liftie's readers (github.com/pirxpilot/liftie, BSD-3-Clause, pinned in the workflow) for the
    resorts in `status/sources.json` named `liftie/…`;
  - our own readers in `status/readers/`, for those named `pisteur/…`. The first, `live-info-table`,
    reads Ski Arlberg's lift table.

  To add a resort, add it to `sources.json` (and its feed to the app's `tools/areas.json`). A reader
  that stops finding lifts gets an empty bulletin, so the app never shows an old day as today.

## Where the data comes from

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the
  Open Database Licence. The maps are a produced work of it.
- Elevation: SRTM (NASA), from the Terrain Tiles open data set on AWS.

Nothing here is private: there are no accounts, addresses or keys in this repository.
