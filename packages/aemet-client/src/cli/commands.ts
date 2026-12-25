import {
  AVALANCHE_AREAS,
  AemetError,
  EXTREME_PARAMETERS,
  FIRE_RISK_AREAS,
  SATELLITE_PRODUCTS,
  TEXT_FORECAST_PERIODS,
  type AvalancheArea,
  type FireRiskDay,
  type NationalForecastPeriod,
  type ProvincialForecastPeriod,
  type RegionalForecastPeriod,
  type TextForecast,
  type UvDay,
} from "../index.js";
import {
  formatBulletin,
  formatDaily,
  formatHourly,
  formatObservations,
  formatRecords,
  table,
} from "./format.js";
import {
  normalizePlace,
  resolveBeach,
  resolveClimateStation,
  resolveMunicipality,
  resolveObservationStation,
  resolveTextArea,
  resolveWarningArea,
} from "./places.js";
import type { Command, CommandContext, Writer } from "./types.js";

const DEFAULT_DAYS = 7;
const OBSERVATION_ROWS = 24;
const CLIMATE_ROWS = 31;

const PERIODS: Record<string, NationalForecastPeriod> = {
  today: TEXT_FORECAST_PERIODS.today,
  tomorrow: TEXT_FORECAST_PERIODS.tomorrow,
  "day-after": TEXT_FORECAST_PERIODS.dayAfterTomorrow,
  medium: TEXT_FORECAST_PERIODS.mediumRange,
  trend: TEXT_FORECAST_PERIODS.trend,
};

const NO_WARNING_SEVERITY = "Minor";
const SEVERITY_COLOURS: Record<string, string> = {
  Moderate: "yellow",
  Severe: "orange",
  Extreme: "red",
};

const forecast: Command = async (ctx) => {
  const { client, flags, stdout } = ctx;
  const { ineCode } = resolveMunicipality(requirePlace(ctx, "municipality"));
  if (flags.hourly) {
    const data = await client.prediction.municipalHourly(ineCode);
    if (flags.json) return printJson(stdout, data);
    stdout.write(data[0] ? formatHourly(data[0]) : "No forecast data.\n");
    return;
  }
  const days = integerFlag(flags.days, "days", 1, DEFAULT_DAYS) ?? DEFAULT_DAYS;
  const data = await client.prediction.municipalDaily(ineCode);
  if (flags.json) return printJson(stdout, data);
  stdout.write(data[0] ? formatDaily(data[0], days) : "No forecast data.\n");
};

const text: Command = async (ctx) => {
  const { client, args, flags, stdout } = ctx;
  const period = PERIODS[flags.period ?? "today"];
  if (!period) {
    throw new AemetError(
      `Invalid --period "${flags.period}". Expected one of ${Object.keys(PERIODS).join(", ")}.`,
    );
  }
  const place = args.join(" ");
  let bulletin: TextForecast;
  if (!place) {
    bulletin = await client.prediction.national(period);
  } else {
    const area = resolveTextArea(place, isProvincialPeriod(period) ? "province" : "region");
    if (area.scope === "country") {
      bulletin = await client.prediction.national(period);
    } else {
      assertPeriod(period, area.scope);
      bulletin =
        area.scope === "province"
          ? await client.prediction.provincial(area.code, period as ProvincialForecastPeriod)
          : await client.prediction.regional(area.code, period as RegionalForecastPeriod);
    }
  }
  if (flags.json) return printJson(stdout, bulletin);
  stdout.write(formatBulletin(bulletin, new Date()));
};

const warnings: Command = async (ctx) => {
  const { client, flags, stdout } = ctx;
  const docs = await client.warnings.latest(resolveWarningArea(requirePlace(ctx, "area")));
  if (flags.json) return printJson(stdout, docs);
  const active = docs
    .map((doc) => doc.alert.info.find((i) => i.language.startsWith("es")) ?? doc.alert.info[0])
    .filter((info) => info !== undefined)
    .filter((info) => info.severity !== NO_WARNING_SEVERITY);
  if (active.length === 0) {
    stdout.write("No active warnings.\n");
    return;
  }
  for (const info of active) {
    const colour = SEVERITY_COLOURS[info.severity];
    stdout.write(
      `[${info.severity}${colour ? `, ${colour}` : ""}] ${info.event} — ${info.headline}\n`,
    );
    stdout.write(`  effective: ${info.effective ?? "n/a"}\n`);
    stdout.write(`  expires: ${info.expires ?? "n/a"}\n`);
    for (const area of info.area.slice(0, 5)) {
      stdout.write(`  area: ${area.areaDesc}\n`);
    }
    stdout.write("\n");
  }
};

const station: Command = async (ctx) => {
  const { client, flags, stdout } = ctx;
  const { idema, label } = await resolveObservationStation(client, requirePlace(ctx, "station"));
  const data = await client.observation.station(idema);
  if (flags.json) return printJson(stdout, data);
  const name = label === idema && data[0] ? `${data[0].ubi} (${idema})` : label;
  stdout.write(`${name}\n\n${formatObservations(data, OBSERVATION_ROWS)}`);
};

const stations: Command = async ({ client, flags, stdout }) => {
  const data = await client.observation.allStations();
  if (flags.json) return printJson(stdout, data);
  const latest = new Map(data.map((s) => [s.idema, s]));
  const rows = [...latest.values()]
    .sort((a, b) => a.ubi.localeCompare(b.ubi))
    .map((s) => [s.idema, s.ubi, `${s.alt} m`, s.ta === undefined ? "-" : `${s.ta}°`]);
  stdout.write(`${table(rows, ["left", "left", "right", "right"])}\n`);
  stdout.write(`\nReporting stations: ${latest.size}\n`);
};

const climate: Command = async (ctx) => {
  const { client, flags, stdout } = ctx;
  if (!flags.from || !flags.to) {
    throw new AemetError("--from and --to are required for `climate`.");
  }
  const { idema, label } = await resolveClimateStation(client, requirePlace(ctx, "station"));
  const data = await client.climatology.daily(idema, flags.from, flags.to);
  if (flags.json) return printJson(stdout, data);
  const rows = data
    .slice(0, CLIMATE_ROWS)
    .map((row) => [
      row.fecha,
      row.tmin ?? "-",
      row.tmed ?? "-",
      row.tmax ?? "-",
      row.prec ?? "-",
      row.racha ?? "-",
    ]);
  stdout.write(`${label}, ${data.length} daily records\n\n`);
  stdout.write(
    `${table(
      [["Date", "Min °C", "Mean °C", "Max °C", "Rain mm", "Gust m/s"], ...rows],
      ["left", "right", "right", "right", "right", "right"],
    )}\n`,
  );
  if (data.length > CLIMATE_ROWS) {
    stdout.write(`  … ${data.length - CLIMATE_ROWS} more rows, use --json to get them all\n`);
  }
};

const records: Command = async (ctx) => {
  const { client, flags, stdout } = ctx;
  const { idema, label } = await resolveClimateStation(client, requirePlace(ctx, "station"));
  const extremes = {
    T: await client.climatology.extremes(idema, EXTREME_PARAMETERS.temperature),
    P: await client.climatology.extremes(idema, EXTREME_PARAMETERS.precipitation),
    V: await client.climatology.extremes(idema, EXTREME_PARAMETERS.wind),
  };
  if (flags.json) return printJson(stdout, extremes);
  const name = label === idema ? `${extremes.T.nombre} (${idema})` : label;
  stdout.write(formatRecords(name, extremes));
};

const uv: Command = async ({ client, args, flags, stdout }) => {
  const day = (integerFlag(flags.day, "day", 0, 4) ?? 0) as UvDay;
  const data = await client.prediction.uvIndex(day);
  const query = normalizePlace(args.join(" "));
  const cities = data.CIUDAD.filter((c) => normalizePlace(c.valor).includes(query));
  if (cities.length === 0) {
    throw new AemetError(
      `AEMET publishes no UV index for "${args.join(" ")}". Run \`uv\` to list the cities.`,
    );
  }
  if (flags.json) return printJson(stdout, { ...data, CIUDAD: cities });
  stdout.write(`Clear-sky maximum UV index for ${data.FECHA_VALIDEZ.slice(0, 10)}\n\n`);
  stdout.write(`${table(cities.map((c) => [c.valor, c.uv]))}\n`);
};

const avalanche: Command = async (ctx) => {
  const { client, flags, stdout } = ctx;
  const bulletin = await client.mountain.avalanche(avalancheArea(requirePlace(ctx, "area")));
  if (flags.json) return printJson(stdout, bulletin);
  stdout.write(formatBulletin(bulletin, new Date()));
};

const beach: Command = async (ctx) => {
  const { client, flags, stdout } = ctx;
  const place = resolveBeach(requirePlace(ctx, "beach"));
  const data = await client.beach.forecast(place.id);
  if (flags.json) return printJson(stdout, data);
  const first = data[0];
  if (!first) {
    stdout.write("No beach forecast data.\n");
    return;
  }
  stdout.write(`${place.name}, ${place.municipality} (${place.id})\n`);
  for (const day of first.prediccion.dia) {
    const air = `air ${day.tMaxima.valor1}°`;
    const water = `water ${day.tAgua.valor1}°`;
    const waves = `waves ${day.oleaje.descripcion1} / ${day.oleaje.descripcion2}`;
    stdout.write(`  ${day.fecha}  ${air}  ${water}  ${waves}  uv ${day.uvMax.valor1}\n`);
  }
};

interface ImageSource {
  url: () => Promise<{ url: string }>;
  image: () => Promise<{ bytes: Uint8Array }>;
}

const radar: Command = async (ctx) => writeImage(ctx, radarSource(ctx, ctx.args[0]));

const map: Command = async (ctx) => {
  const [product, area] = ctx.args;
  return writeImage(ctx, mapSource(ctx, product, area));
};

export const COMMANDS: Record<string, Command> = {
  forecast,
  text,
  warnings,
  station,
  stations,
  climate,
  records,
  uv,
  avalanche,
  beach,
  radar,
  map,
};

function radarSource({ client }: CommandContext, code: string | undefined): ImageSource {
  return code
    ? {
        url: () => client.radar.regionalUrl(code),
        image: () => client.radar.regionalImage(code),
      }
    : { url: () => client.radar.nationalUrl(), image: () => client.radar.nationalImage() };
}

function mapSource(
  ctx: CommandContext,
  product: string | undefined,
  area: string | undefined,
): ImageSource {
  const { client, flags } = ctx;
  switch (product) {
    case "analysis":
      return { url: () => client.maps.analysisUrl(), image: () => client.maps.analysisImage() };
    case "lightning":
      return { url: () => client.lightning.mapUrl(), image: () => client.lightning.mapImage() };
    case "sst":
    case "vegetation": {
      const code = product === "sst" ? SATELLITE_PRODUCTS.sst : SATELLITE_PRODUCTS.nvdi;
      return {
        url: () => client.satellite.productUrl(code),
        image: () => client.satellite.productImage(code),
      };
    }
    case "fire": {
      const zone =
        normalizePlace(area ?? "") === "canarias"
          ? FIRE_RISK_AREAS.canarias
          : FIRE_RISK_AREAS.peninsula;
      const day = (integerFlag(flags.day, "day", 0, 7) ?? 0) as FireRiskDay | 0;
      return day === 0
        ? {
            url: () => client.fires.estimatedRiskUrl(zone),
            image: () => client.fires.estimatedRiskImage(zone),
          }
        : {
            url: () => client.fires.forecastRiskUrl(day, zone),
            image: () => client.fires.forecastRiskImage(day, zone),
          };
    }
    default:
      throw new AemetError(
        `Unknown map "${product ?? ""}". Expected analysis, lightning, fire, sst or vegetation.`,
      );
  }
}

async function writeImage({ flags, stdout }: CommandContext, source: ImageSource): Promise<void> {
  if (flags.download) {
    stdout.write((await source.image()).bytes);
    return;
  }
  const result = await source.url();
  if (flags.json) return printJson(stdout, result);
  stdout.write(`${result.url}\n`);
}

function isProvincialPeriod(period: NationalForecastPeriod): boolean {
  return period === TEXT_FORECAST_PERIODS.today || period === TEXT_FORECAST_PERIODS.tomorrow;
}

function assertPeriod(period: NationalForecastPeriod, scope: "province" | "region"): void {
  const available = Object.entries(PERIODS).filter(([, code]) =>
    scope === "province" ? isProvincialPeriod(code) : code !== "tendencia",
  );
  if (!available.some(([, code]) => code === period)) {
    throw new AemetError(
      `AEMET writes no such text for a ${scope}. Use --period ${available.map(([name]) => name).join(", ")}.`,
    );
  }
}

function avalancheArea(input: string): AvalancheArea {
  const query = normalizePlace(input);
  if (query === "0" || query.includes("catal")) return AVALANCHE_AREAS.pirineoCatalan;
  if (query === "1" || /navarr|arag/.test(query)) return AVALANCHE_AREAS.pirineoNavarroYAragones;
  throw new AemetError(
    `Unknown avalanche area "${input}". AEMET covers "catalan" and "navarro-aragones" Pyrenees.`,
  );
}

function requirePlace({ args }: CommandContext, name: string): string {
  const value = args.join(" ").trim();
  if (!value) throw new AemetError(`Missing required argument: <${name}>.`);
  return value;
}

function integerFlag(
  value: string | undefined,
  name: string,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new AemetError(
      `Invalid --${name} "${value}". Expected an integer from ${min} to ${max}.`,
    );
  }
  return parsed;
}

function printJson(stdout: Writer, value: unknown): void {
  stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}
