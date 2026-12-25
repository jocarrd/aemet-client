import {
  FORECAST_PROVINCES,
  FORECAST_REGIONS,
  type ForecastProvince,
  type ForecastRegion,
} from "aemet-client";
import { provinceName } from "aemet-client/data";
import { ResolutionError, normalize, resolveCapArea, resolveMunicipality } from "../resolve.js";

const PROVINCE_ALIASES: Record<string, keyof typeof FORECAST_PROVINCES> = {
  araba: "alava",
  alacant: "alicante",
  castello: "castellon",
  coruna: "aCoruna",
  lacoruna: "aCoruna",
  gerona: "girona",
  lerida: "lleida",
  orense: "ourense",
  vizcaya: "bizkaia",
  guipuzcoa: "gipuzkoa",
  nafarroa: "navarra",
  rioja: "laRioja",
  ibiza: "ibizaYFormentera",
  eivissa: "ibizaYFormentera",
  formentera: "ibizaYFormentera",
  gomera: "laGomera",
};

const ISLAND_PREFIXES = new Set(["07", "35", "38"]);

export type ForecastArea =
  { scope: "province"; code: ForecastProvince } | { scope: "region"; code: ForecastRegion };

export function resolveForecastArea(input: string, prefer: "province" | "region"): ForecastArea {
  const province = findProvince(input);
  const region = findRegion(input);
  if (prefer === "region") {
    if (region) return { scope: "region", code: region };
    throw new ResolutionError(
      `AEMET only writes this forecast for whole autonomous communities, not for "${input}"`,
      "Repeat with the community name (e.g. 'Aragón', 'Andalucía').",
    );
  }
  if (province) return { scope: "province", code: province };
  if (region) return { scope: "region", code: region };
  return { scope: "province", code: provinceOfMunicipality(input) };
}

function findProvince(input: string): ForecastProvince | undefined {
  const query = normalize(input);
  const key = PROVINCE_ALIASES[query];
  if (key) return FORECAST_PROVINCES[key];
  return Object.entries(FORECAST_PROVINCES).find(([name]) => normalize(name) === query)?.[1];
}

function findRegion(input: string): ForecastRegion | undefined {
  try {
    const { key } = resolveCapArea(input);
    return key in FORECAST_REGIONS
      ? FORECAST_REGIONS[key as keyof typeof FORECAST_REGIONS]
      : undefined;
  } catch (err) {
    if (err instanceof ResolutionError) return undefined;
    throw err;
  }
}

function provinceOfMunicipality(input: string): ForecastProvince {
  const { ineCode, name } = resolveMunicipality(input);
  const prefix = ineCode.slice(0, 2);
  if (ISLAND_PREFIXES.has(prefix)) {
    throw new ResolutionError(
      `${name} is in ${provinceName(ineCode)}, where AEMET writes one forecast per island`,
      "Repeat with the island name (e.g. 'Tenerife', 'Mallorca').",
    );
  }
  return prefix as ForecastProvince;
}
