import type {
  ClimatologyExtremes,
  MunicipalDailyForecast,
  MunicipalDailyForecastDay,
  MunicipalHourlyForecast,
  StationObservation,
  TextBulletin,
} from "../index.js";

const WEEKDAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec Year".split(" ");
const MS_TO_KMH = 3.6;
const MS_PER_DAY = 86_400_000;

type Align = "left" | "right";

export function table(rows: string[][], align: Align[] = []): string {
  const widths = (rows[0] ?? []).map((_, i) => Math.max(...rows.map((r) => (r[i] ?? "").length)));
  return rows
    .map((row) =>
      `  ${row
        .map((cell, i) =>
          align[i] === "right" ? cell.padStart(widths[i] ?? 0) : cell.padEnd(widths[i] ?? 0),
        )
        .join("  ")}`.trimEnd(),
    )
    .join("\n");
}

export function formatDaily(forecast: MunicipalDailyForecast, days: number): string {
  const rows = forecast.prediccion.dia.slice(0, days).map((day) => {
    const wind = strongestWind(day);
    const gust = maxNumber(day.rachaMax.map((g) => g.value));
    const snow = day.cotaNieveProv.find((s) => s.value)?.value;
    return [
      formatDay(day.fecha),
      skyOf(day),
      `${day.temperatura.minima}°`,
      `${day.temperatura.maxima}°`,
      percent(maxNumber(day.probPrecipitacion.map((p) => p.value))),
      wind ? `${wind.direccion} ${wind.velocidad}` : "-",
      gust ? String(gust) : "-",
      snow ? `${snow} m` : "-",
      day.uvMax !== undefined ? String(day.uvMax) : "-",
    ];
  });
  const header = ["", "Sky", "Min", "Max", "Rain", "Wind km/h", "Gust", "Snow line", "UV"];
  return `${heading(forecast)}\n\n${table(
    [header, ...rows],
    ["left", "left", "right", "right", "right", "left", "right", "right", "right"],
  )}\n`;
}

export function formatHourly(forecast: MunicipalHourlyForecast): string {
  const rows = forecast.prediccion.dia.flatMap((day) =>
    day.temperatura.map((entry, index) => {
      const at = <T extends { periodo?: string }>(list: T[] | undefined) =>
        list?.find((item) => item.periodo === entry.periodo);
      const wind = day.vientoAndRachaMax?.find(
        (w) => w.periodo === entry.periodo && w.direccion !== undefined,
      );
      const gust = day.vientoAndRachaMax?.find(
        (w) => w.periodo === entry.periodo && w.value !== undefined,
      );
      return [
        index === 0 ? formatDay(day.fecha) : "",
        `${entry.periodo}:00`,
        at(day.estadoCielo)?.descripcion ?? "-",
        `${entry.value}°`,
        `${formatRain(at(day.precipitacion)?.value)} mm`,
        wind ? `${wind.direccion?.[0] ?? "-"} ${wind.velocidad?.[0] ?? "-"}` : "-",
        gust?.value ?? "-",
      ];
    }),
  );
  const header = ["", "Hour", "Sky", "Temp", "Rain", "Wind km/h", "Gust"];
  return `${heading(forecast)}\n\n${table(
    [header, ...rows],
    ["left", "left", "left", "right", "right", "left", "right"],
  )}\n`;
}

export function formatObservations(observations: StationObservation[], limit: number): string {
  const rows = [...observations]
    .sort((a, b) => b.fint.localeCompare(a.fint))
    .slice(0, limit)
    .map((obs) => [
      obs.fint.slice(0, 16).replace("T", " "),
      optional(obs.ta, "°"),
      optional(obs.hr, " %"),
      optional(obs.vv === undefined ? undefined : Math.round(obs.vv * MS_TO_KMH)),
      optional(obs.vmax === undefined ? undefined : Math.round(obs.vmax * MS_TO_KMH)),
      optional(obs.prec, " mm"),
    ]);
  return `${table(
    [["Time (UTC)", "Temp", "Humidity", "Wind km/h", "Gust", "Rain"], ...rows],
    ["left", "right", "right", "right", "right", "right"],
  )}\n`;
}

export function formatRecords(label: string, extremes: ClimatologyExtremes): string {
  const { T, P, V } = extremes;
  const rows = MONTHS.map((month, i) => [
    month,
    record(tenths(T.temMax[i], "°"), T.diaMax[i], monthOf(i, T.mesMax), T.anioMax[i]),
    record(tenths(T.temMin[i], "°"), T.diaMin[i], monthOf(i, T.mesMin), T.anioMin[i]),
    record(
      tenths(P.precMaxDia[i], " mm"),
      P.diaMaxDia[i],
      monthOf(i, P.mesMaxDia),
      P.anioMaxDia[i],
    ),
    record(V.rachMax[i] && `${V.rachMax[i]} km/h`, V.dia[i], monthOf(i, V.mes), V.anio[i]),
  ]);
  return `${label}\n\n${table([
    ["", "Highest temp", "Lowest temp", "Wettest day", "Strongest gust"],
    ...rows,
  ])}\n`;
}

export function formatBulletin(bulletin: TextBulletin, now: Date): string {
  const stale = staleDays(bulletin, now);
  const notice =
    stale > 1 ? `Note: AEMET issued this text ${stale} days ago and has not replaced it.\n\n` : "";
  return `${notice}${bulletin.text}\n`;
}

export function staleDays(bulletin: TextBulletin, now: Date): number {
  if (!bulletin.issuedAt) return 0;
  const issued = Date.parse(`${bulletin.issuedAt.slice(0, 10)}T00:00:00Z`);
  return Math.floor((now.getTime() - issued) / MS_PER_DAY);
}

function heading(forecast: { nombre: string; provincia: string; elaborado: string }): string {
  return `${forecast.nombre} (${forecast.provincia}), issued ${forecast.elaborado.slice(0, 16).replace("T", " ")}`;
}

function formatDay(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : WEEKDAY.format(date).replace(",", "");
}

function skyOf(day: MunicipalDailyForecastDay): string {
  return day.estadoCielo.find((s) => s.descripcion)?.descripcion ?? "-";
}

function strongestWind(day: MunicipalDailyForecastDay) {
  return day.viento
    .filter((w) => w.direccion && Number(w.velocidad) > 0)
    .sort((a, b) => Number(b.velocidad) - Number(a.velocidad))[0];
}

function maxNumber(values: Array<string | number | undefined>): number | undefined {
  const numbers = values
    .filter((v) => v !== undefined && v !== "")
    .map(Number)
    .filter(Number.isFinite);
  return numbers.length > 0 ? Math.max(...numbers) : undefined;
}

function percent(value: number | undefined): string {
  return value === undefined ? "-" : `${value} %`;
}

function formatRain(value: string | undefined): string {
  if (!value) return "-";
  return value === "Ip" ? "<0.1" : value;
}

function optional(value: number | undefined, unit = ""): string {
  return value === undefined ? "-" : `${value}${unit}`;
}

function tenths(value: string | undefined, unit: string): string | undefined {
  const parsed = Number(value);
  if (!value || !Number.isFinite(parsed)) return undefined;
  return `${(parsed / 10).toFixed(1)}${unit}`;
}

function monthOf(index: number, annualMonth: string): string {
  return MONTHS[index < 12 ? index : Number(annualMonth) - 1] ?? "";
}

function record(
  value: string | undefined,
  day: string | undefined,
  month: string,
  year: string | undefined,
): string {
  return value ? `${value} (${day} ${month} ${year})` : "-";
}
