import { AemetError } from "../../errors.js";
import type { RequestOptions } from "../../transport.js";
import { Resource } from "../base.js";
import {
  POLLUTION_STATIONS,
  type PollutionMeasurement,
  type PollutionReading,
  type PollutionStation,
} from "./types.js";

const STATIONS = new Set<string>(Object.values(POLLUTION_STATIONS));
const LINE_RE = /^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})\s+(.*)$/;
const READING_RE =
  /([A-Za-z0-9]+)\((\d+)\):\s*([+-]?\d+(?:\.\d+)?)\s+(\S+)\s+CV:\s*(\S+)\s+FC:\s*(\S+)/g;

export class AirQualityResource extends Resource {
  async backgroundPollution(
    station: PollutionStation,
    options: RequestOptions = {},
  ): Promise<PollutionMeasurement[]> {
    return parseFinn(await this.backgroundPollutionRaw(station, options), String(station));
  }

  async backgroundPollutionRaw(
    station: PollutionStation,
    options: RequestOptions = {},
  ): Promise<string> {
    assertStation(station);
    const { data } = await this.transport.requestText(
      `/red/especial/contaminacionfondo/estacion/${station}`,
      options,
    );
    return data;
  }
}

function parseFinn(text: string, station: string): PollutionMeasurement[] {
  const measurements: PollutionMeasurement[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = LINE_RE.exec(line.trim());
    if (!match) continue;
    const [, dd, mm, yyyy, hh, mi, rest] = match;
    measurements.push({
      station,
      timestamp: `${yyyy}-${mm}-${dd}T${hh}:${mi}:00`,
      readings: parseReadings(rest ?? ""),
    });
  }
  return measurements;
}

function parseReadings(rest: string): PollutionReading[] {
  const readings: PollutionReading[] = [];
  READING_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = READING_RE.exec(rest)) !== null) {
    const [, parameter, code, value, unit, validity, factor] = match;
    const parsedFactor = Number(factor);
    readings.push({
      parameter: parameter ?? "",
      code: code ?? "",
      value: Number(value),
      unit: unit ?? "",
      validity: validity ?? "",
      ...(Number.isFinite(parsedFactor) ? { factor: parsedFactor } : {}),
    });
  }
  return readings;
}

function assertStation(station: string): void {
  if (!STATIONS.has(station)) {
    throw new AemetError(
      `Invalid pollution station: ${JSON.stringify(station)}. Expected one of ${[...STATIONS].join(", ")}.`,
    );
  }
}
