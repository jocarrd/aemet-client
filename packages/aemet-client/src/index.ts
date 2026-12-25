export { AemetClient, type AemetClientConfig } from "./client.js";
export {
  Transport,
  type TransportConfig,
  type RequestOptions,
  type EnvelopeResult,
  type FetchLike,
  DEFAULT_BASE_URL,
} from "./transport.js";
export {
  AemetError,
  AemetAuthError,
  AemetNotFoundError,
  AemetRateLimitError,
  AemetServerError,
  AemetNetworkError,
  AemetInvalidResponseError,
  type AemetErrorContext,
} from "./errors.js";
export { type AemetEnvelope, isAemetEnvelope } from "./types/envelope.js";
export { Resource, type DownloadedFile, type FileUrl } from "./resources/base.js";
export { type TextBulletin } from "./utils/bulletin.js";
export {
  PredictionResource,
  type MunicipioCode,
  type ForecastOrigin,
  type PeriodValue,
  type PeriodDescribedValue,
  type WindEntry,
  type TemperatureEntry,
  type MunicipalDailyForecast,
  type MunicipalDailyForecastDay,
  type MunicipalHourlyForecast,
  type HourlyForecastDay,
  type HourlyHumidityEntry,
  type BulkDailyDay,
  type BulkDailyRange,
  type BulkForecast,
  type BulkForecastFile,
  type BulkHourlyDay,
  type BulkPeriodValue,
  type BulkWind,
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
} from "./resources/prediction/index.js";
export {
  ObservationResource,
  type IdemaCode,
  type StationObservation,
  MESSAGE_TYPES,
  type BufrDocument,
  type BufrElement,
  type BufrNode,
  type MessageType,
  type ObservationMessageFile,
} from "./resources/observation/index.js";
export {
  WarningsResource,
  parseCapXml,
  parseTar,
  type TarEntry,
  isGzip,
  gunzip,
  CAP_AREAS,
  type CapAlert,
  type CapInfo,
  type CapArea,
  type CapValuePair,
  type CapStatus,
  type CapMsgType,
  type CapScope,
  type CapUrgency,
  type CapSeverity,
  type CapCertainty,
  type CapAreaCode,
  type CapDocument,
  type CapArchiveFile,
} from "./resources/warnings/index.js";
export {
  ClimatologyResource,
  type ClimatologyDaily,
  type ClimatologyMonthly,
  type ClimatologyNormal,
  type ClimatologyNormalField,
  type ClimatologyNormalStat,
  type ClimatologyNormalVariable,
  type ClimatologyExtremes,
  type ExtremeParameter,
  type PrecipitationExtremes,
  type StationExtremesBase,
  type StationInventoryEntry,
  type StationShapefileLayer,
  type TemperatureExtremes,
  type WindExtremes,
  EXTREME_PARAMETERS,
  STATION_SHAPEFILE_LAYERS,
} from "./resources/climatology/index.js";
export {
  BeachResource,
  BeachForecastUnavailableError,
  type BeachForecast,
  type BeachForecastDay,
  type BeachForecastOrigin,
  type BeachMorningAfternoon,
  type BeachDailyValue,
  type BeachThermalSensation,
  type PlayaCode,
} from "./resources/beach/index.js";
export {
  MountainResource,
  AVALANCHE_AREAS,
  MOUNTAIN_AREAS,
  type AvalancheArea,
  type AvalancheBulletin,
  type MountainArea,
  type MountainDay,
  type MountainBulletin,
  type MountainBulletinSection,
  type MountainBulletinItem,
  type MountainBulletinParagraph,
  type MountainOrigin,
} from "./resources/mountain/index.js";
export {
  MaritimeResource,
  HIGH_SEAS_AREAS,
  COASTAL_AREAS,
  type HighSeasArea,
  type CoastalArea,
  type MaritimeForecast,
  type MaritimeForecastSubzone,
} from "./resources/maritime/index.js";
export {
  RadarResource,
  REGIONAL_RADARS,
  type RegionalRadarCode,
  type RadarImage,
} from "./resources/radar/index.js";
export {
  SatelliteResource,
  SATELLITE_PRODUCTS,
  type SatelliteProduct,
  type SatelliteImage,
} from "./resources/satellite/index.js";
export {
  MapsResource,
  SIGNIFICANT_MAP_AREAS,
  SIGNIFICANT_MAP_PERIODS,
  type SignificantMapArea,
  type SignificantMapPeriod,
  type MapImage,
} from "./resources/maps/index.js";
export {
  AntarcticaResource,
  ANTARCTICA_STATIONS,
  type AntarcticaStation,
  type AntarcticaObservation,
} from "./resources/antarctica/index.js";
export {
  AirQualityResource,
  POLLUTION_STATIONS,
  type PollutionStation,
  type PollutionReading,
  type PollutionMeasurement,
} from "./resources/airQuality/index.js";
export {
  FiresResource,
  FIRE_RISK_AREAS,
  type FireRiskArea,
  type FireRiskDay,
  type FireRiskImage,
} from "./resources/fires/index.js";
export { LightningResource, type LightningImage } from "./resources/lightning/index.js";
export {
  MunicipalitiesResource,
  type MunicipalityRecord,
} from "./resources/municipalities/index.js";
export {
  OzoneResource,
  OZONE_PROFILE_STATIONS,
  type OzoneProfile,
  type OzoneProfileLevel,
  type OzoneProfileStation,
  type OzoneStationValue,
  type OzoneTotals,
} from "./resources/ozone/index.js";
export {
  RadiationResource,
  type RadiationReading,
  type RadiationReport,
  type RadiationSeries,
  type RadiationStation,
  type RadiationType,
} from "./resources/radiation/index.js";
export { toAemetDate, parseSpanishNumber, type AemetDateInput } from "./utils/date.js";
export {
  haversine,
  findNearest,
  findNearestN,
  parseAemetCoordinate,
  type GeoPoint,
  type NearestMatch,
} from "./utils/geo.js";
export { MemoryCacheAdapter, type CacheAdapter, type CacheConfig } from "./cache/index.js";
