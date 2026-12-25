# Changelog

All notable changes to `aemet-client` are documented here. This project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). While the package is
below 1.0, breaking changes land in minor releases.

## [0.7.0] — 2026-12-26

### Added

- `aemet-client/data`: the 591 beaches AEMET forecasts (`BEACHES`), with
  `findBeaches` and `findBeachesByPlace`.
- CLI: `beach` takes a name or a municipality (`beach "La Concha, Suances"`), and
  `--version` prints the version.

### Changed

- The package no longer ships source maps: it unpacks to 2.8 MB, down from 8.8.

## [0.6.0] — 2026-12-26

Every route of the official specification is now covered: 64, up from 22. All of
them were checked against the live API.

### Breaking

- **`warnings`**: 11 of the 18 regional codes in `CAP_AREAS` pointed to another
  region, so `CAP_AREAS.laRioja` returned the warnings for Murcia. They now
  match the zones AEMET sends. `ceutaMelilla` is replaced by `ceuta` and
  `melilla`, which are separate areas. **If you copied a code by hand, check
  it.**
- **`aemet-client/data`**: 52 entries that are not municipalities today are gone, such
  as merged towns and shared pastures.

### Added

- `prediction`: `national`, `regional` and `provincial` (written forecasts),
  `uvIndex`, `municipalDailyAll` and `municipalHourlyAll`.
- `warnings.archive`, with every warning since June 2018.
- `climatology`: `dailyAllStations`, `extremes`, `stations`, `stationShapefile`,
  `waterBalance` and `monthlySummary`. AEMET currently answers the last two with
  an empty body.
- `mountain.avalanche`, `observation.messages`, and the new resources `fires`,
  `lightning`, `ozone`, `radiation` and `municipalities`.
- `aemet-client/data`: official names in every co-official language, population,
  and `provinceName`. Searches find "Lleida" and "Donostia", and the most
  populated match comes first.
- CLI: places by name (`forecast Logroño`), full daily and hourly tables, and the
  commands `text`, `records`, `uv`, `avalanche` and `map`.
- `Transport.requestText`, cached like `request`.

### Fixed

- The CLI printed nothing when run through `npx` or any other symlink.
- A 401 is retried unless the key is malformed. AEMET rejects some requests made
  with a key past its renewal date and accepts the next one. The error now
  carries AEMET's explanation.
- `municipalDaily` returned names with a broken encoding ("LogroÃ±o").
- `timeoutMs` and `signal` also cover the download of the body. The timeout
  counts from the last data received, so long downloads are not cut.
- An error that AEMET serves in place of the data is thrown instead of returned.
- Impossible dates such as `2026-13-45` are rejected before the request.
- Images report their real type. AEMET labels some GIFs as JSON.
- The dataset was missing Martorell and Balmaseda, and five municipalities had
  the wrong name.
- The CLI no longer lists green bulletins as active warnings.

## [0.5.2] — 2026-12-25

### Dependencies

- `fast-xml-parser` 5.11.2 → 5.12.2.

## [0.5.1] — 2026-10-12

### Dependencies

- `fast-xml-parser` 5.11.1 → 5.11.2.

## [0.5.0] — 2026-09-12

Everything below was measured against the live API with a valid key and
cross-checked with the OpenAPI specification AEMET publishes at
`opendata.aemet.es/AEMET_OpenData_specification.json`.

### Breaking

- **`beach`**: `BeachForecastDay` now describes what AEMET actually returns.
  `estadoCielo`, `viento` and `oleaje` carry a morning and an afternoon value
  (`f1` and `f2`, each with its description), not a single one. `tMaxima`,
  `tAgua` and `uvMax` are objects with `valor1`, not numbers. `fecha`,
  `localidad` and `id` are numbers. `municipio`, `subZona` and `origen.enlace`
  are gone, because the API never sent them. Beach codes are validated as
  exactly 7 digits (5-digit INE code plus a 2-digit index).
- **`climatology`**: `ClimatologyNormal` no longer declares invented fields
  (`p_med`, `t_med`, `d_llu`, `i_med`). Normals are 43 variables across 11
  statistical suffixes (`_md`, `_mn`, `_q1`..`_q4`, `_max`, `_min`, `_s`, `_cv`,
  `_n`), now composed as a type. Note the values use a decimal point, unlike
  daily and monthly records, which use a comma.
- **`mountain`**: forecast and past summary were inverted. AEMET serves both
  under the `pasada` path segment, and the one with `/dia/{day}` is the
  forecast. Area codes are `peu1`, `nav1`, `arn1`, `cat1`, `rio1`, `arn2`,
  `mad2`, `gre1` and `nev1`, not `"1"`–`"8"`. The payload is a sectioned text
  bulletin, not days with a snow line, so `MountainForecast` and friends are
  replaced by `MountainBulletin`.
- **`radar`**: the regional codes `vc`, `lc`, `lp` and `mh` do not exist. The
  table now holds the 15 official ones.
- **`airQuality`**: the route had an extra `/red/{network}` segment and the
  response is a plain-text FINN file in ISO-8859-15, not JSON. It is parsed into
  `PollutionMeasurement[]`; `backgroundPollutionRaw()` returns the original
  text. `POLLUTION_NETWORKS` is replaced by `POLLUTION_STATIONS`.
- **`satellite`**: only `nvdi` and `sst` exist as products.

### Fixed

- Daily climate queries are capped at **186 days**, the real AEMET limit,
  instead of five years. Monthly queries are capped at **3 years** (36 months)
  and were not validated at all before. Both errors now say how to split the
  request.
- Passing an invalid area, station or product code fails client-side with the
  list of valid values, instead of reaching AEMET and returning a bare 404.
- A 404 on a beach forecast is reported as `BeachForecastUnavailableError`,
  explaining the product only runs from May to September.

### Documented

- `docs/endpoints.md` records the endpoints AEMET no longer serves: the
  significant weather maps were retired on 2020-01-22 and the archive answers
  "no data" for every date, and `/red/radar/nacional` has been failing upstream.
