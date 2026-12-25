import { AemetError } from "../../errors.js";
import type { RequestOptions } from "../../transport.js";
import { toAemetDate, type AemetDateInput } from "../../utils/date.js";
import { Resource, type FileUrl } from "../base.js";
import {
  SIGNIFICANT_MAP_AREAS,
  SIGNIFICANT_MAP_PERIODS,
  type MapImage,
  type SignificantMapArea,
  type SignificantMapPeriod,
} from "./types.js";

const AREAS = new Set<string>(Object.values(SIGNIFICANT_MAP_AREAS));
const PERIODS = new Set<string>(Object.values(SIGNIFICANT_MAP_PERIODS));
const LABEL = "Map image";

export class MapsResource extends Resource {
  async analysisUrl(options: RequestOptions = {}): Promise<FileUrl> {
    return this.fileUrl("/mapasygraficos/analisis", LABEL, options);
  }

  async analysisImage(options: RequestOptions = {}): Promise<MapImage> {
    return this.file("/mapasygraficos/analisis", LABEL, options);
  }

  async significantMapUrl(
    date: AemetDateInput,
    area: SignificantMapArea,
    period: SignificantMapPeriod,
    options: RequestOptions = {},
  ): Promise<FileUrl> {
    return this.fileUrl(significantMapEndpoint(date, area, period), LABEL, options);
  }

  async significantMapImage(
    date: AemetDateInput,
    area: SignificantMapArea,
    period: SignificantMapPeriod,
    options: RequestOptions = {},
  ): Promise<MapImage> {
    return this.file(significantMapEndpoint(date, area, period), LABEL, options);
  }
}

function significantMapEndpoint(
  date: AemetDateInput,
  area: SignificantMapArea,
  period: SignificantMapPeriod,
): string {
  const day = toAemetDate(date).slice(0, 10);
  assertArea(area);
  assertPeriod(period);
  return `/mapasygraficos/mapassignificativos/fecha/${day}/${area}/${period}`;
}

function assertArea(area: string): void {
  if (!AREAS.has(area)) {
    throw new AemetError(
      `Invalid map area: ${JSON.stringify(area)}. Expected one of ${[...AREAS].join(", ")}.`,
    );
  }
}

function assertPeriod(period: string): void {
  if (!PERIODS.has(period)) {
    throw new AemetError(
      `Invalid map period: ${JSON.stringify(period)}. Expected one of ${[...PERIODS].join(", ")}.`,
    );
  }
}
