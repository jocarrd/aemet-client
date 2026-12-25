import type { RequestOptions } from "../../transport.js";
import { assertOneOf } from "../../utils/assert.js";
import { parseShortDate, parseSemicolonCsv, toNumber } from "../../utils/csv.js";
import { Resource } from "../base.js";
import {
  OZONE_PROFILE_STATIONS,
  type OzoneProfile,
  type OzoneProfileLevel,
  type OzoneProfileStation,
  type OzoneTotals,
} from "./types.js";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const LAUNCH_RE = /Started at\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s+(\d{2}):(\d{2})\s+UTC/;
const INTEGRATED_RE = /Integrated Ozone \[DU\]:\s*([\d.]+)/;
const RESIDUAL_RE = /Residual Ozone\s+\[DU\]:\s*([\d.]+)/;
const LEVEL_COLUMNS = 12;

export class OzoneResource extends Resource {
  async totals(options: RequestOptions = {}): Promise<OzoneTotals> {
    const { data } = await this.transport.requestText("/red/especial/ozono", options);
    return parseTotals(data);
  }

  async profile(station: OzoneProfileStation, options: RequestOptions = {}): Promise<OzoneProfile> {
    return parseProfile(await this.profileRaw(station, options), station);
  }

  async profileRaw(station: OzoneProfileStation, options: RequestOptions = {}): Promise<string> {
    assertOneOf(station, Object.values(OZONE_PROFILE_STATIONS), "ozone profile station");
    const { data } = await this.transport.requestText(
      `/red/especial/perfilozono/estacion/${station}`,
      options,
    );
    return data;
  }
}

function parseTotals(text: string): OzoneTotals {
  const rows = parseSemicolonCsv(text);
  const date = parseShortDate(rows[1]?.[0]);
  const stations = rows.slice(3).map(([name = "", idema = "", value]) => {
    const ozone = toNumber(value);
    return { name, idema, ...(ozone !== undefined ? { ozone } : {}) };
  });
  return { ...(date !== undefined ? { date } : {}), stations };
}

function parseProfile(text: string, station: OzoneProfileStation): OzoneProfile {
  const launchedAt = parseLaunch(text);
  const integratedOzone = toNumber(INTEGRATED_RE.exec(text)?.[1]);
  const residualOzone = toNumber(RESIDUAL_RE.exec(text)?.[1]);
  const levels: OzoneProfileLevel[] = [];
  for (const line of text.split(/\r?\n/)) {
    const level = parseLevel(line);
    if (level) levels.push(level);
  }
  return {
    station,
    ...(launchedAt !== undefined ? { launchedAt } : {}),
    ...(integratedOzone !== undefined ? { integratedOzone } : {}),
    ...(residualOzone !== undefined ? { residualOzone } : {}),
    levels,
  };
}

function parseLevel(line: string): OzoneProfileLevel | undefined {
  const values = line.trim().split(/\s+/).map(Number);
  if (values.length !== LEVEL_COLUMNS || values.some((v) => !Number.isFinite(v))) return undefined;
  const [minutes, seconds, ...rest] = values as number[];
  const [
    pressure,
    height,
    temperature,
    humidity,
    virtualTemperature,
    dewPointDepression,
    lapseRate,
    ascentRate,
    ozonePartialPressure,
    sondeTemperature,
  ] = rest as [number, number, number, number, number, number, number, number, number, number];
  return {
    elapsedSeconds: minutes! * 60 + seconds!,
    pressure,
    height,
    temperature,
    humidity,
    virtualTemperature,
    dewPointDepression,
    lapseRate,
    ascentRate,
    ozonePartialPressure,
    sondeTemperature,
  };
}

function parseLaunch(text: string): string | undefined {
  const match = LAUNCH_RE.exec(text);
  if (!match) return undefined;
  const [, day, month, year, hour, minute] = match;
  const monthIndex = MONTHS.indexOf((month ?? "").slice(0, 3).toLowerCase());
  if (monthIndex === -1) return undefined;
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${day!.padStart(2, "0")}T${hour}:${minute}:00Z`;
}
