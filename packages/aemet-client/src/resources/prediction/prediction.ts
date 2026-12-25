import type { RequestOptions } from "../../transport.js";
import { readArchive, repairMojibake } from "../../utils/archive.js";
import { assertMunicipio, assertOneOf } from "../../utils/assert.js";
import { parseTextBulletin } from "../../utils/bulletin.js";
import { toAemetDate } from "../../utils/date.js";
import { Resource } from "../base.js";
import {
  toBulkForecastFiles,
  type BulkDailyDay,
  type BulkForecastFile,
  type BulkHourlyDay,
} from "./bulk.js";
import {
  FORECAST_PROVINCES,
  FORECAST_REGIONS,
  TEXT_FORECAST_PERIODS,
  type ForecastProvince,
  type ForecastRegion,
  type NationalForecastPeriod,
  type ProvincialForecastPeriod,
  type RegionalForecastPeriod,
  type TextForecast,
  type TextForecastOptions,
  type UvDay,
  type UvForecast,
} from "./text.js";
import type { MunicipalDailyForecast, MunicipalHourlyForecast, MunicipioCode } from "./types.js";

const NATIONAL_PERIODS = Object.values(TEXT_FORECAST_PERIODS);
const REGIONAL_PERIODS = NATIONAL_PERIODS.filter((period) => period !== "tendencia");
const PROVINCIAL_PERIODS: readonly ProvincialForecastPeriod[] = ["hoy", "manana"];
const UV_DAYS: readonly UvDay[] = [0, 1, 2, 3, 4];
const BULK_LABEL = "Bulk municipal forecast";

export class PredictionResource extends Resource {
  async municipalDaily(
    municipio: MunicipioCode,
    options: RequestOptions = {},
  ): Promise<MunicipalDailyForecast[]> {
    assertMunicipio(municipio);
    const { data } = await this.transport.request<MunicipalDailyForecast[]>(
      `/prediccion/especifica/municipio/diaria/${municipio}`,
      options,
    );
    return data.map(normalizeForecast);
  }

  async municipalHourly(
    municipio: MunicipioCode,
    options: RequestOptions = {},
  ): Promise<MunicipalHourlyForecast[]> {
    assertMunicipio(municipio);
    const { data } = await this.transport.request<MunicipalHourlyForecast[]>(
      `/prediccion/especifica/municipio/horaria/${municipio}`,
      options,
    );
    return data.map(normalizeForecast);
  }

  async municipalDailyAll(options: RequestOptions = {}): Promise<BulkForecastFile<BulkDailyDay>[]> {
    const { bytes } = await this.file(
      "/prediccion/especifica/municipio/diaria/todos",
      BULK_LABEL,
      options,
    );
    return toBulkForecastFiles<BulkDailyDay>(await readArchive(bytes));
  }

  async municipalHourlyAll(
    options: RequestOptions = {},
  ): Promise<BulkForecastFile<BulkHourlyDay>[]> {
    const { bytes } = await this.file(
      "/prediccion/especifica/municipio/horaria/todos",
      BULK_LABEL,
      options,
    );
    return toBulkForecastFiles<BulkHourlyDay>(await readArchive(bytes));
  }

  async national(
    period: NationalForecastPeriod,
    options: TextForecastOptions = {},
  ): Promise<TextForecast> {
    assertOneOf(period, NATIONAL_PERIODS, "national forecast period");
    return this.#text(`/prediccion/nacional/${period}`, options);
  }

  async regional(
    region: ForecastRegion,
    period: RegionalForecastPeriod,
    options: TextForecastOptions = {},
  ): Promise<TextForecast> {
    assertOneOf(region, Object.values(FORECAST_REGIONS), "forecast region");
    assertOneOf(period, REGIONAL_PERIODS, "regional forecast period");
    return this.#text(`/prediccion/ccaa/${period}/${region}`, options);
  }

  async provincial(
    province: ForecastProvince,
    period: ProvincialForecastPeriod,
    options: TextForecastOptions = {},
  ): Promise<TextForecast> {
    assertOneOf(province, Object.values(FORECAST_PROVINCES), "forecast province");
    assertOneOf(period, PROVINCIAL_PERIODS, "provincial forecast period");
    return this.#text(`/prediccion/provincia/${period}/${province}`, options);
  }

  async uvIndex(day: UvDay = 0, options: RequestOptions = {}): Promise<UvForecast> {
    assertOneOf(day, UV_DAYS, "UV forecast day");
    const { data } = await this.transport.request<UvForecast>(
      `/prediccion/especifica/uvi/${day}`,
      options,
    );
    return data;
  }

  async #text(endpoint: string, options: TextForecastOptions): Promise<TextForecast> {
    const { issuedOn, ...request } = options;
    const path =
      issuedOn === undefined
        ? endpoint
        : `${endpoint}/elaboracion/${toAemetDate(issuedOn).slice(0, 10)}`;
    const { data } = await this.transport.requestText(path, request);
    return parseTextBulletin(data);
  }
}

function normalizeForecast<
  T extends { id: string; version: string; nombre: string; provincia: string },
>(item: T): T {
  const out = { ...item };
  if (item.nombre) out.nombre = repairMojibake(item.nombre);
  if (item.provincia) out.provincia = repairMojibake(item.provincia);
  if (item.id !== undefined && item.id !== null) out.id = String(item.id);
  if (item.version !== undefined && item.version !== null) out.version = String(item.version);
  return out;
}
