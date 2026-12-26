#!/usr/bin/env node
import { appendFileSync, writeFileSync } from "node:fs";
import { AemetClient, AemetInvalidResponseError, AemetNotFoundError } from "../dist/index.js";

const SPEC_URL = "https://opendata.aemet.es/AEMET_OpenData_specification.json";
const SPEC_TRIES = 3;
const PAUSE_MS = 2_000;
const RETRY_WAIT_MS = Number(process.env.CHECK_RETRY_WAIT_MS ?? 5 * 60_000);
const REPORT_FILE = process.env.CHECK_REPORT_FILE;
const DAY_MS = 86_400_000;

const now = new Date();
const daysAgo = (days) => new Date(now.getTime() - days * DAY_MS).toISOString().slice(0, 10);
const lastYear = now.getUTCFullYear() - 1;
const beachSeason = daysAgo(0).slice(5) >= "05-20" && daysAgo(0).slice(5) <= "09-10";

const filled = (value) => Array.isArray(value) && value.length > 0;
const hasText = (value) => value.text.length > 0;
const isImage = (value) => value.contentType.startsWith("image/");

const text = (scope, area, period, issued = false) => ({
  route: `/prediccion/${scope}/${period}${area ? `/{${scope}}` : ""}${issued ? "/elaboracion/{fecha}" : ""}`,
  run: (client) => {
    const options = issued ? [{ issuedOn: daysAgo(1) }] : [];
    if (scope === "nacional") return client.prediction.national(period, ...options);
    if (scope === "ccaa") return client.prediction.regional(area, period, ...options);
    return client.prediction.provincial(area, period, ...options);
  },
  ok: hasText,
  ...(issued ? { mayBeMissing: "AEMET keeps the texts of some days only" } : {}),
});

const DAILY = "/valores/climatologicos/diarios/datos/fechaini/{fechaIniStr}/fechafin/{fechaFinStr}";

const CHECKS = [
  ...[false, true].flatMap((issued) => [
    ...["hoy", "manana", "pasadomanana", "medioplazo", "tendencia"].map((p) =>
      text("nacional", undefined, p, issued),
    ),
    ...["hoy", "manana", "pasadomanana", "medioplazo"].map((p) => text("ccaa", "gal", p, issued)),
    ...["hoy", "manana"].map((p) => text("provincia", "28", p, issued)),
  ]),
  {
    route: "/prediccion/especifica/municipio/diaria/{municipio}",
    run: (c) => c.prediction.municipalDaily("28079"),
    ok: (v) => typeof v[0].prediccion.dia[0].temperatura.maxima === "number",
  },
  {
    route: "/prediccion/especifica/municipio/horaria/{municipio}",
    run: (c) => c.prediction.municipalHourly("28079"),
    ok: (v) => filled(v[0].prediccion.dia),
  },
  {
    route: "/prediccion/especifica/municipio/diaria/todos",
    run: (c) => c.prediction.municipalDailyAll(),
    ok: (v) => v.length > 8000,
  },
  {
    route: "/prediccion/especifica/municipio/horaria/todos",
    run: (c) => c.prediction.municipalHourlyAll(),
    ok: (v) => v.length > 8000,
  },
  {
    route: "/prediccion/especifica/uvi/{dia}",
    run: (c) => c.prediction.uvIndex(0),
    ok: (v) => v.CIUDAD.length > 40,
  },
  {
    route: "/prediccion/especifica/playa/{playa}",
    run: (c) => c.beach.forecast("3908503"),
    ok: (v) => filled(v[0].prediccion.dia),
    ...(beachSeason ? {} : { mayBeMissing: "outside the bathing season" }),
  },
  {
    route: "/prediccion/especifica/montaña/pasada/area/{area}/dia/{dia}",
    run: (c) => c.mountain.forecast("arn1", 0),
    ok: filled,
  },
  {
    route: "/prediccion/especifica/montaña/pasada/area/{area}",
    run: (c) => c.mountain.past("arn1"),
    ok: filled,
  },
  {
    route: "/prediccion/especifica/nivologica/{area}",
    run: (c) => c.mountain.avalanche("1"),
    ok: hasText,
  },
  {
    route: "/prediccion/maritima/altamar/area/{area}",
    run: (c) => c.maritime.highSeas("1"),
    ok: Boolean,
  },
  {
    route: "/prediccion/maritima/costera/costa/{costa}",
    run: (c) => c.maritime.coastal("41"),
    ok: Boolean,
  },
  {
    route: "/observacion/convencional/todas",
    run: (c) => c.observation.allStations(),
    ok: (v) => v.length > 1000,
  },
  {
    route: "/observacion/convencional/datos/estacion/{idema}",
    run: (c) => c.observation.station("3195"),
    ok: filled,
  },
  {
    route: "/observacion/convencional/mensajes/tipomensaje/{tipomensaje}",
    run: (c) => c.observation.messages("climat"),
    ok: filled,
  },
  {
    route: "/avisos_cap/ultimoelaborado/area/{area}",
    run: (c) => c.warnings.latest("esp"),
    ok: filled,
  },
  {
    route: "/avisos_cap/archivo/fechaini/{fechaIniStr}/fechafin/{fechaFinStr}",
    run: (c) => c.warnings.archive(daysAgo(2), daysAgo(2)),
    ok: filled,
  },
  {
    route: `${DAILY}/estacion/{idema}`,
    run: (c) => c.climatology.daily("3195", daysAgo(20), daysAgo(10)),
    ok: filled,
  },
  {
    route: `${DAILY}/todasestaciones`,
    run: (c) => c.climatology.dailyAllStations(daysAgo(10), daysAgo(10)),
    ok: (v) => v.length > 300,
  },
  {
    route:
      "/valores/climatologicos/mensualesanuales/datos/anioini/{anioIniStr}/aniofin/{anioFinStr}/estacion/{idema}",
    run: (c) => c.climatology.monthly("3195", lastYear, lastYear),
    ok: filled,
  },
  {
    route: "/valores/climatologicos/normales/estacion/{idema}",
    run: (c) => c.climatology.normals("3195"),
    ok: (v) => v.length === 13,
  },
  {
    route: "/valores/climatologicos/valoresextremos/parametro/{parametro}/estacion/{idema}",
    run: (c) => c.climatology.extremes("3195", "T"),
    ok: (v) => v.temMax.length === 13,
  },
  {
    route: "/valores/climatologicos/inventarioestaciones/todasestaciones",
    run: (c) => c.climatology.stationInventory(),
    ok: (v) => v.length > 500,
  },
  {
    route: "/valores/climatologicos/inventarioestaciones/estaciones/{estaciones}",
    run: (c) => c.climatology.stations(["3195", "9170"]),
    ok: (v) => v.length === 2,
  },
  {
    route: "/productos/climatologicos/capasshape/{tipoestacion}",
    run: (c) => c.climatology.stationShapefile("automaticas"),
    ok: (v) => v.bytes.length > 1000,
  },
  {
    route: "/productos/climatologicos/balancehidrico/{anio}/{decena}",
    run: (c) => c.climatology.waterBalance(lastYear, 10),
    ok: Boolean,
    mayBeMissing: "AEMET answered with an empty body in December 2026",
  },
  {
    route: "/productos/climatologicos/resumenclimatologico/nacional/{anio}/{mes}",
    run: (c) => c.climatology.monthlySummary(lastYear, 6),
    ok: Boolean,
    mayBeMissing: "AEMET answered with an empty body in December 2026",
  },
  {
    route: "/red/radar/nacional",
    run: (c) => c.radar.nationalImage(),
    ok: isImage,
    mayBeMissing: "AEMET answered 404 in December 2026",
  },
  {
    route: "/red/radar/regional/{radar}",
    run: (c) => c.radar.regionalImage("ma"),
    ok: isImage,
  },
  { route: "/red/rayos/mapa", run: (c) => c.lightning.mapImage(), ok: isImage },
  { route: "/satelites/producto/nvdi", run: (c) => c.satellite.productImage("nvdi"), ok: isImage },
  { route: "/satelites/producto/sst", run: (c) => c.satellite.productImage("sst"), ok: isImage },
  { route: "/mapasygraficos/analisis", run: (c) => c.maps.analysisImage(), ok: isImage },
  {
    route: "/mapasygraficos/mapassignificativos/fecha/{fecha}/{ambito}/{dia}",
    run: (c) => c.maps.significantMapImage(daysAgo(1), "esp", "c"),
    ok: isImage,
    mayBeMissing: "AEMET answered \"no data\" for every date tried in December 2026",
  },
  {
    route: "/incendios/mapasriesgo/estimado/area/{area}",
    run: (c) => c.fires.estimatedRiskImage("p"),
    ok: isImage,
  },
  {
    route: "/incendios/mapasriesgo/previsto/dia/{dia}/area/{area}",
    run: (c) => c.fires.forecastRiskImage(1, "p"),
    ok: isImage,
  },
  {
    route: "/red/especial/ozono",
    run: (c) => c.ozone.totals(),
    ok: (v) => filled(v.stations),
  },
  {
    route: "/red/especial/perfilozono/estacion/{estacion}",
    run: (c) => c.ozone.profile("peninsula"),
    ok: (v) => filled(v.levels),
  },
  {
    route: "/red/especial/radiacion",
    run: (c) => c.radiation.daily(),
    ok: (v) => v.stations.length > 10,
  },
  {
    route: "/red/especial/contaminacionfondo/estacion/{nombre_estacion}",
    run: (c) => c.airQuality.backgroundPollution("07"),
    ok: Boolean,
  },
  {
    route:
      "/antartida/datos/fechaini/{fechaIniStr}/fechafin/{fechaFinStr}/estacion/{identificacion}",
    run: (c) => c.antarctica.observations("89064", `${lastYear}-01-15`, `${lastYear}-01-16`),
    ok: filled,
  },
  {
    route: "/maestro/municipios",
    run: (c) => c.municipalities.all(),
    ok: (v) => v.length > 8000,
  },
  {
    route: "/maestro/municipio/{municipio}",
    run: (c) => c.municipalities.get("26089"),
    ok: (v) => v[0].nombre === "Logroño",
  },
];

const client = new AemetClient({ timeoutMs: 45_000, maxRetries: 1 });
const results = new Map();
writeReport(["The check did not finish."]);

await runAll(CHECKS);
const failed = CHECKS.filter((check) => results.get(check)?.broken);
if (failed.length > 0) {
  console.log(`\nRepeating ${failed.length} checks in ${RETRY_WAIT_MS / 1000} s\n`);
  await sleep(RETRY_WAIT_MS);
  await runAll(failed);
}

const specification = await compareSpecification();
const report = writeReport(specification);
console.log(`\n${report}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
const broken = [...results.values()].some((result) => result.broken);
process.exitCode = broken || specification.length > 0 ? 1 : 0;

async function runAll(checks) {
  for (const check of checks) {
    const result = await attempt(check);
    results.set(check, result);
    console.log(`${result.broken ? "FAIL" : result.error ? "gap " : "ok  "} ${check.route}`);
    if (result.error) console.log(`     ${result.error}`);
    writeReport(["The check did not finish."]);
    await sleep(PAUSE_MS);
  }
}

async function attempt({ run, ok, mayBeMissing }) {
  try {
    const value = await run(client);
    return ok(value)
      ? { broken: false }
      : { broken: true, error: "the answer does not have the expected content" };
  } catch (error) {
    const absent =
      error instanceof AemetNotFoundError ||
      (error instanceof AemetInvalidResponseError && /empty/i.test(error.message));
    return {
      broken: !(mayBeMissing && absent),
      error: [error.name, error.message, error.description].filter(Boolean).join(": "),
    };
  }
}

async function compareSpecification() {
  let paths;
  for (let tries = 1; !paths; tries += 1) {
    try {
      const response = await fetch(SPEC_URL, { signal: AbortSignal.timeout(45_000) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      paths = Object.keys((await response.json()).paths);
    } catch (error) {
      if (tries === SPEC_TRIES) return [`the specification could not be read: ${error.message}`];
      await sleep(PAUSE_MS * 5);
    }
  }
  const shape = (path) => path.replace(/^\/api/, "").replace(/\{[^}]*\}/g, "{}");
  const published = new Map(paths.map((path) => [shape(path), path]));
  const known = new Map(CHECKS.map(({ route }) => [shape(route), route]));
  return [
    ...[...published].filter(([key]) => !known.has(key)).map(([, path]) => `new: \`${path}\``),
    ...[...known].filter(([key]) => !published.has(key)).map(([, path]) => `gone: \`${path}\``),
  ];
}

function writeReport(specificationLines) {
  const entries = [...results];
  const working = entries.filter(([, result]) => !result.error).length;
  const lines = [
    `${working} of ${CHECKS.length} routes work.`,
    ...section(
      "Broken routes",
      entries
        .filter(([, result]) => result.broken)
        .map(([check, result]) => `\`${check.route}\`: ${result.error}`),
    ),
    ...section("AEMET's specification", specificationLines),
    ...section(
      "Known gaps, not counted as failures",
      entries
        .filter(([, result]) => result.error && !result.broken)
        .map(([check, result]) => `\`${check.route}\`: ${check.mayBeMissing} (${result.error})`),
    ),
  ].join("\n");
  if (REPORT_FILE) writeFileSync(REPORT_FILE, `${lines}\n`);
  return lines;
}

function section(title, lines) {
  return lines.length > 0 ? ["", `### ${title}`, "", ...lines.map((line) => `- ${line}`)] : [];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
