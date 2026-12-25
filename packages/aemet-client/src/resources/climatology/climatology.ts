import { AemetError } from "../../errors.js";
import type { RequestOptions } from "../../transport.js";
import { assertIdema, assertOneOf } from "../../utils/assert.js";
import { toAemetDate, type AemetDateInput } from "../../utils/date.js";
import { Resource, type DownloadedFile } from "../base.js";
import {
  EXTREME_PARAMETERS,
  STATION_SHAPEFILE_LAYERS,
  type ClimatologyDaily,
  type ClimatologyExtremes,
  type ClimatologyMonthly,
  type ClimatologyNormal,
  type ExtremeParameter,
  type StationInventoryEntry,
  type StationShapefileLayer,
} from "./types.js";

const YEAR_RE = /^\d{4}$/;
const MAX_DAILY_RANGE_DAYS = 186;
const MAX_DAILY_ALL_STATIONS_DAYS = 15;
const MAX_MONTHLY_RANGE_YEARS = 3;
const MAX_TEN_DAY_PERIOD = 36;

export class ClimatologyResource extends Resource {
  async daily(
    idema: string,
    from: AemetDateInput,
    to: AemetDateInput,
    options: RequestOptions = {},
  ): Promise<ClimatologyDaily[]> {
    assertIdema(idema);
    const fromStr = toAemetDate(from);
    const toStr = toAemetDate(to);
    assertRange(fromStr, toStr, MAX_DAILY_RANGE_DAYS);
    const { data } = await this.transport.request<ClimatologyDaily[]>(
      `/valores/climatologicos/diarios/datos/fechaini/${fromStr}/fechafin/${toStr}/estacion/${idema}`,
      options,
    );
    return data;
  }

  async dailyAllStations(
    from: AemetDateInput,
    to: AemetDateInput,
    options: RequestOptions = {},
  ): Promise<ClimatologyDaily[]> {
    const fromStr = toAemetDate(from);
    const toStr = toAemetDate(to);
    assertRange(fromStr, toStr, MAX_DAILY_ALL_STATIONS_DAYS);
    const { data } = await this.transport.request<ClimatologyDaily[]>(
      `/valores/climatologicos/diarios/datos/fechaini/${fromStr}/fechafin/${toStr}/todasestaciones`,
      options,
    );
    return data;
  }

  async monthly(
    idema: string,
    fromYear: number | string,
    toYear: number | string,
    options: RequestOptions = {},
  ): Promise<ClimatologyMonthly[]> {
    assertIdema(idema);
    const fromY = assertYear(fromYear, "fromYear");
    const toY = assertYear(toYear, "toYear");
    if (toY < fromY) {
      throw new AemetError(`toYear (${toY}) must be >= fromYear (${fromY}).`);
    }
    if (toY - fromY > MAX_MONTHLY_RANGE_YEARS) {
      throw new AemetError(
        `Year range ${fromY}-${toY} exceeds AEMET's limit of 36 months for monthly/annual values. ` +
          `Request it in chunks of at most ${MAX_MONTHLY_RANGE_YEARS + 1} calendar years (toYear - fromYear <= ${MAX_MONTHLY_RANGE_YEARS}).`,
      );
    }
    const { data } = await this.transport.request<ClimatologyMonthly[]>(
      `/valores/climatologicos/mensualesanuales/datos/anioini/${fromY}/aniofin/${toY}/estacion/${idema}`,
      options,
    );
    return data;
  }

  async normals(idema: string, options: RequestOptions = {}): Promise<ClimatologyNormal[]> {
    assertIdema(idema);
    const { data } = await this.transport.request<ClimatologyNormal[]>(
      `/valores/climatologicos/normales/estacion/${idema}`,
      options,
    );
    return data;
  }

  async stationInventory(options: RequestOptions = {}): Promise<StationInventoryEntry[]> {
    const { data } = await this.transport.request<StationInventoryEntry[]>(
      "/valores/climatologicos/inventarioestaciones/todasestaciones",
      options,
    );
    return data;
  }

  async stations(idemas: string[], options: RequestOptions = {}): Promise<StationInventoryEntry[]> {
    if (idemas.length === 0) throw new AemetError("Pass at least one station idema.");
    idemas.forEach(assertIdema);
    const { data } = await this.transport.request<StationInventoryEntry[]>(
      `/valores/climatologicos/inventarioestaciones/estaciones/${idemas.join(",")}`,
      options,
    );
    return data;
  }

  async extremes<P extends ExtremeParameter>(
    idema: string,
    parameter: P,
    options: RequestOptions = {},
  ): Promise<ClimatologyExtremes[P]> {
    assertIdema(idema);
    assertOneOf(parameter, Object.values(EXTREME_PARAMETERS), "extreme parameter");
    const { data } = await this.transport.request<ClimatologyExtremes[P]>(
      `/valores/climatologicos/valoresextremos/parametro/${parameter}/estacion/${idema}`,
      options,
    );
    return data;
  }

  async stationShapefile(
    layer: StationShapefileLayer,
    options: RequestOptions = {},
  ): Promise<DownloadedFile> {
    assertOneOf(layer, Object.values(STATION_SHAPEFILE_LAYERS), "shapefile layer");
    return this.file(`/productos/climatologicos/capasshape/${layer}`, "Station shapefile", options);
  }

  async waterBalance(
    year: number | string,
    tenDayPeriod: number,
    options: RequestOptions = {},
  ): Promise<DownloadedFile> {
    const yyyy = assertYear(year, "year");
    const period = assertIntegerBetween(tenDayPeriod, 1, MAX_TEN_DAY_PERIOD, "ten-day period");
    return this.file(
      `/productos/climatologicos/balancehidrico/${yyyy}/${period}`,
      "Water balance bulletin",
      options,
    );
  }

  async monthlySummary(
    year: number | string,
    month: number,
    options: RequestOptions = {},
  ): Promise<DownloadedFile> {
    const yyyy = assertYear(year, "year");
    const mm = assertIntegerBetween(month, 1, 12, "month");
    return this.file(
      `/productos/climatologicos/resumenclimatologico/nacional/${yyyy}/${mm}`,
      "Monthly climate summary",
      options,
    );
  }
}

function assertYear(value: number | string, field: string): number {
  const str = String(value);
  if (!YEAR_RE.test(str)) {
    throw new AemetError(`Invalid ${field}: ${JSON.stringify(value)}. Expected 4-digit year.`);
  }
  return Number.parseInt(str, 10);
}

function assertIntegerBetween(value: number, min: number, max: number, field: string): string {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new AemetError(
      `Invalid ${field}: ${JSON.stringify(value)}. Expected an integer from ${min} to ${max}.`,
    );
  }
  return String(value).padStart(2, "0");
}

function assertRange(from: string, to: string, maxDays: number): void {
  const fromDate = parseAemetDate(from);
  const toDate = parseAemetDate(to);
  if (toDate.getTime() < fromDate.getTime()) {
    throw new AemetError(`to (${to}) must be >= from (${from}).`);
  }
  const days = (toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24);
  if (days > maxDays) {
    throw new AemetError(
      `Date range ${from} to ${to} spans ${Math.round(days)} days and exceeds AEMET's limit of ` +
        `${maxDays} days for this query. Request it in chunks of at most ${maxDays} days.`,
    );
  }
}

function parseAemetDate(value: string): Date {
  const iso = value.replace("UTC", "Z");
  return new Date(iso);
}
