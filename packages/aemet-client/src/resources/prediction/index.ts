export { PredictionResource } from "./prediction.js";
export type {
  MunicipioCode,
  ForecastOrigin,
  PeriodValue,
  PeriodDescribedValue,
  WindEntry,
  TemperatureEntry,
  MunicipalDailyForecast,
  MunicipalDailyForecastDay,
  MunicipalHourlyForecast,
  HourlyForecastDay,
  HourlyHumidityEntry,
} from "./types.js";
export type {
  BulkDailyDay,
  BulkDailyRange,
  BulkForecast,
  BulkForecastFile,
  BulkHourlyDay,
  BulkPeriodValue,
  BulkWind,
} from "./bulk.js";
export {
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
  type UvCity,
  type UvDay,
  type UvForecast,
} from "./text.js";
