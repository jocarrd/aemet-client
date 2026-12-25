import type { TextBulletin } from "../../utils/bulletin.js";
import type { AemetDateInput } from "../../utils/date.js";
import type { RequestOptions } from "../../transport.js";

export const TEXT_FORECAST_PERIODS = {
  today: "hoy",
  tomorrow: "manana",
  dayAfterTomorrow: "pasadomanana",
  mediumRange: "medioplazo",
  trend: "tendencia",
} as const;

export type NationalForecastPeriod =
  (typeof TEXT_FORECAST_PERIODS)[keyof typeof TEXT_FORECAST_PERIODS];
export type RegionalForecastPeriod = Exclude<NationalForecastPeriod, "tendencia">;
export type ProvincialForecastPeriod = "hoy" | "manana";

export const FORECAST_REGIONS = {
  andalucia: "and",
  aragon: "arn",
  asturias: "ast",
  baleares: "bal",
  canarias: "coo",
  cantabria: "can",
  castillaYLeon: "cle",
  castillaLaMancha: "clm",
  cataluna: "cat",
  valencia: "val",
  extremadura: "ext",
  galicia: "gal",
  madrid: "mad",
  murcia: "mur",
  navarra: "nav",
  paisVasco: "pva",
  laRioja: "rio",
} as const;

export type ForecastRegion = (typeof FORECAST_REGIONS)[keyof typeof FORECAST_REGIONS];

export const FORECAST_PROVINCES = {
  alava: "01",
  albacete: "02",
  alicante: "03",
  almeria: "04",
  avila: "05",
  badajoz: "06",
  barcelona: "08",
  burgos: "09",
  caceres: "10",
  cadiz: "11",
  castellon: "12",
  ciudadReal: "13",
  cordoba: "14",
  aCoruna: "15",
  cuenca: "16",
  girona: "17",
  granada: "18",
  guadalajara: "19",
  gipuzkoa: "20",
  huelva: "21",
  huesca: "22",
  jaen: "23",
  leon: "24",
  lleida: "25",
  laRioja: "26",
  lugo: "27",
  madrid: "28",
  malaga: "29",
  murcia: "30",
  navarra: "31",
  ourense: "32",
  asturias: "33",
  palencia: "34",
  pontevedra: "36",
  salamanca: "37",
  cantabria: "39",
  segovia: "40",
  sevilla: "41",
  soria: "42",
  tarragona: "43",
  teruel: "44",
  toledo: "45",
  valencia: "46",
  valladolid: "47",
  bizkaia: "48",
  zamora: "49",
  zaragoza: "50",
  ceuta: "51",
  melilla: "52",
  menorca: "071",
  mallorca: "072",
  ibizaYFormentera: "073",
  lanzarote: "351",
  fuerteventura: "352",
  granCanaria: "353",
  tenerife: "381",
  laGomera: "382",
  laPalma: "383",
  elHierro: "384",
} as const;

export type ForecastProvince = (typeof FORECAST_PROVINCES)[keyof typeof FORECAST_PROVINCES];

export type TextForecast = TextBulletin;

export interface TextForecastOptions extends RequestOptions {
  issuedOn?: AemetDateInput;
}

export type UvDay = 0 | 1 | 2 | 3 | 4;

export interface UvCity {
  id: string;
  valor: string;
  uv: string;
  canarias: string;
}

export interface UvForecast {
  FECHA_ELABORACION: string;
  FECHA_MOD: string;
  FECHA_VALIDEZ: string;
  CIUDAD: UvCity[];
}
