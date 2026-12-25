import type { RequestOptions } from "../../transport.js";
import { parseSemicolonCsv, parseShortDate, toNumber } from "../../utils/csv.js";
import { Resource } from "../base.js";
import type {
  RadiationReading,
  RadiationReport,
  RadiationSeries,
  RadiationStation,
  RadiationType,
} from "./types.js";

const TYPES: Record<string, RadiationType> = {
  GL: "global",
  DF: "diffuse",
  DT: "direct",
  UVB: "ultraviolet",
  IR: "infrared",
};
const TYPE_COLUMN = "Tipo";
const TOTAL_COLUMN = "SUMA";

export class RadiationResource extends Resource {
  async daily(options: RequestOptions = {}): Promise<RadiationReport> {
    const { data } = await this.transport.requestText("/red/especial/radiacion", options);
    return parseReport(data);
  }
}

function parseReport(text: string): RadiationReport {
  const [, dateRow, header = [], ...rows] = parseSemicolonCsv(text);
  const date = parseShortDate(dateRow?.[0]);
  return {
    ...(date !== undefined ? { date } : {}),
    stations: rows.map((row) => parseStation(header, row)),
  };
}

function parseStation(header: string[], row: string[]): RadiationStation {
  const [name = "", idema = ""] = row;
  const series: RadiationStation["series"] = {};
  let current: RadiationSeries | undefined;
  for (let i = 2; i < header.length; i += 1) {
    const column = header[i];
    if (column === TYPE_COLUMN) {
      const type = TYPES[row[i] ?? ""];
      current = type && {
        unit: type === "ultraviolet" ? "J/m2" : "10 kJ/m2",
        readings: [] as RadiationReading[],
      };
      if (type && current) series[type] = current;
      continue;
    }
    const value = toNumber(row[i]);
    if (!current || value === undefined) continue;
    if (column === TOTAL_COLUMN) current.total = value;
    else current.readings.push({ hour: Number(column), value });
  }
  for (const [type, entry] of Object.entries(series)) {
    if (entry.readings.length === 0 && entry.total === undefined) {
      delete series[type as RadiationType];
    }
  }
  return { name, idema, series };
}
