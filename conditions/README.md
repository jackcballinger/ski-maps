# Mountain conditions

`run.mjs` writes one small JSON file per Pisteur area (`<area>.json`, plus `conditions.json` saying how each source
went), which the Mountain conditions workflow publishes on the `conditions` release a few times a day. The app
downloads its area's file and keeps the last one for offline use.

Each file has:

- `avalanche`: for each warning service whose regions the area's lift stations are in, the highest danger level
  (1–5, EAWS scale) over those regions, the day the bulletin is for, when it's valid until, the regions by name, how
  the worst region's rating splits by height or time of day, the credit to show and a link to the full bulletin.
  `uncovered` lists the area's regions with no level (a service we don't read, a bulletin that couldn't be had or
  that doesn't rate the region) and `complete` is true only when there are none. `null` outside the EAWS countries.
  A bulletin that has run out is never written; nothing is guessed.
- `forecast`: three days from today (the area's own time) of snowfall at the top and bottom lift stations (cm), the
  freezing level in the skiing day (average 09:00–16:00, m), temperatures at the top and bottom, wind and gusts at
  the top, and today's sunrise and sunset. `null` if Open-Meteo didn't answer.

`areas.json` holds each area's highest and lowest lift stations and its EAWS micro-regions. It's made from the app's
areas by `node conditions/map-areas.mjs <ski-app checkout>`; run it again when areas are added (an area missing
from it simply gets no file, and the app shows nothing).

## Sources and terms

Avalanche bulletins, CAAMLv6 JSON, all published openly under CC BY 4.0 with no key:

| Service | Regions | Terms |
| --- | --- | --- |
| Avalanche Warning Services of Tyrol, South Tyrol, Trentino and Carinthia | AT-07, IT-32-BZ, IT-32-TN, AT-02 | avalanche.report/more/open-data: CC BY 4.0; cite the service, link the original, mark changes, don't imply endorsement; identify requests with a unique User-Agent |
| Lawinenwarndienste Salzburg, Steiermark, Vorarlberg, Bayern | AT-05, AT-06, AT-08, DE-BY | lawinen-warnung.eu/more/open-data: all data CC BY 4.0 |
| WSL Institute for Snow and Avalanche Research SLF | CH | slf.ch SLF data service: CC BY 4.0; a clearly visible credit to the SLF and a link to www.slf.ch |
| AINEVA (Piemonte, Valle d'Aosta, Lombardia, Veneto) | IT-21, IT-23, IT-25, IT-34 | bollettini.aineva.it open data: CC BY 4.0; ownership stays with each regional administration |

Not read: Météo-France (its avalanche bulletins now come only through its API portal, which needs an account and
key), Andorra (no open licence found), and North America (avalanche.org asks for permission first; Avalanche Canada
shares data on request). Areas there get the forecast only.

Region outlines: EAWS micro-regions, gitlab.com/eaws/eaws-regions, CC0.

The level shown is a summary (the highest level in the area's regions), not the bulletin itself, so the app says so,
names the service and links to the full bulletin.

Forecast: Open-Meteo (open-meteo.com), free for non-commercial use (Pisteur has no ads or subscriptions), under
10,000 calls a day; data CC BY 4.0, credited as "Weather data by Open-Meteo.com" with a link next to the data.
Each run asks once per 50 points (two points per area), so about 75 points five times a day.

Requests carry `User-Agent: Pisteur conditions (github.com/jackcballinger/ski-maps)` and nothing about any user.

## Tests

    node --test conditions/test/*.test.mjs

Fixtures are bulletins saved on 2026-12-20, trimmed to their ratings and regions, and an Open-Meteo answer.
