import {
  findBeaches,
  findMunicipalitiesByName,
  findMunicipalityByCode,
  provinceName,
  type Beach,
  type Municipality,
} from "../data/index.js";
import {
  AemetError,
  CAP_AREAS,
  FORECAST_PROVINCES,
  FORECAST_REGIONS,
  findNearest,
  parseAemetCoordinate,
  type AemetClient,
} from "../index.js";

const MAX_CANDIDATES = 8;
const BEACH_CODE_RE = /^\d{7}$/;
const INE_CODE_RE = /^\d{5}$/;
const STATION_RE = /^(?=.*\d)[0-9A-Z]{3,6}$/i;

const VALENCIAN_COMMUNITY_RE = /^comuni(dad|tat)valenciana$/;

const PLACE_ALIASES: Record<string, string> = {
  catalunya: "cataluna",
  catalonia: "cataluna",
  euskadi: "paisvasco",
  nafarroa: "navarra",
  cyl: "castillayleon",
  castillaleon: "castillayleon",
  clm: "castillalamancha",
  comunidaddemadrid: "madrid",
  comunidadforaldenavarra: "navarra",
  comunidadvalenciana: "valencia",
  comunitatvalenciana: "valencia",
  regiondemurcia: "murcia",
  principadodeasturias: "asturias",
  illesbalears: "baleares",
  islasbaleares: "baleares",
  islascanarias: "canarias",
  rioja: "larioja",
  coruna: "acoruna",
  lacoruna: "acoruna",
  gerona: "girona",
  lerida: "lleida",
  orense: "ourense",
  vizcaya: "bizkaia",
  guipuzcoa: "gipuzkoa",
  araba: "alava",
  alacant: "alicante",
  castello: "castellon",
  ibiza: "ibizayformentera",
  eivissa: "ibizayformentera",
  formentera: "ibizayformentera",
  espana: "esp",
  spain: "esp",
};

export function normalizePlace(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function resolveMunicipality(input: string): Municipality {
  if (INE_CODE_RE.test(input)) {
    const municipality = findMunicipalityByCode(input);
    if (municipality) return municipality;
    throw new AemetError(`No municipality has the code ${input}.`);
  }
  const matches = findMunicipalitiesByName(input, MAX_CANDIDATES);
  const exact = matches.filter((m) =>
    [m.name, ...(m.aliases ?? [])].some((name) => normalizePlace(name) === normalizePlace(input)),
  );
  const candidates = exact.length > 0 ? exact : matches;
  if (candidates.length === 1) return candidates[0]!;
  if (candidates.length === 0) {
    throw new AemetError(`No municipality matches "${input}".`);
  }
  const list = candidates
    .map((m) => `  ${m.ineCode}  ${m.name} (${provinceName(m.ineCode) ?? "?"})`)
    .join("\n");
  throw new AemetError(
    `"${input}" matches several municipalities. Repeat with the full name or the code:\n${list}`,
  );
}

export function resolveBeach(input: string): { id: string; label: string } {
  const matches = findBeaches(input);
  if (matches.length === 0 && BEACH_CODE_RE.test(input)) return { id: input, label: input };
  if (matches.length === 1) return describeBeach(matches[0]!);
  if (matches.length === 0) {
    throw new AemetError(
      `No beach matches "${input}". Use its name, its municipality or the 7-digit AEMET code.`,
    );
  }
  const list = matches
    .slice(0, MAX_CANDIDATES)
    .map((b) => `  ${b.id}  ${b.name} (${b.municipality})`)
    .join("\n");
  const omitted = matches.length - MAX_CANDIDATES;
  throw new AemetError(
    `"${input}" matches several beaches. Add the municipality after a comma or use the code:\n${list}${omitted > 0 ? `\n  … and ${omitted} more` : ""}`,
  );
}

function describeBeach(beach: Beach): { id: string; label: string } {
  return { id: beach.id, label: `${beach.name}, ${beach.municipality} (${beach.id})` };
}

export function resolveWarningArea(input: string): string {
  if (/^\d{2}$/.test(input)) return input;
  return pick(input, CAP_AREAS, "autonomous community");
}

export function resolveTextArea(
  input: string,
  prefer: "province" | "region",
):
  | { scope: "country" }
  | { scope: "region"; code: (typeof FORECAST_REGIONS)[keyof typeof FORECAST_REGIONS] }
  | { scope: "province"; code: (typeof FORECAST_PROVINCES)[keyof typeof FORECAST_PROVINCES] } {
  const query = normalizePlace(input);
  if (query === "esp" || PLACE_ALIASES[query] === "esp") return { scope: "country" };
  const province = lookup(input, FORECAST_PROVINCES);
  const region = lookup(input, FORECAST_REGIONS);
  const regionFirst = prefer === "region" || VALENCIAN_COMMUNITY_RE.test(query);
  if (region && (regionFirst || !province)) return { scope: "region", code: region };
  if (province) return { scope: "province", code: province };
  throw new AemetError(
    `No province, island or autonomous community matches "${input}". ` +
      `Use a name such as "La Rioja", "Tenerife" or "Andalucía".`,
  );
}

export async function resolveObservationStation(
  client: AemetClient,
  input: string,
): Promise<{ idema: string; label: string }> {
  if (STATION_RE.test(input) && !/^\d{5}$/.test(input)) return { idema: input, label: input };
  const place = resolveMunicipality(input);
  const stations = await client.observation.allStations();
  const nearest = findNearest(place, stations, (s) => ({ lat: s.lat, lon: s.lon }));
  if (!nearest) throw new AemetError(`No reporting station near ${place.name}.`);
  return describeStation(nearest.item.idema, nearest.item.ubi, nearest.distance, place.name);
}

export async function resolveClimateStation(
  client: AemetClient,
  input: string,
): Promise<{ idema: string; label: string }> {
  if (STATION_RE.test(input) && !/^\d{5}$/.test(input)) return { idema: input, label: input };
  const place = resolveMunicipality(input);
  const stations = (await client.climatology.stationInventory()).flatMap((s) => {
    try {
      return [
        { ...s, lat: parseAemetCoordinate(s.latitud), lon: parseAemetCoordinate(s.longitud) },
      ];
    } catch {
      return [];
    }
  });
  const nearest = findNearest(place, stations, (s) => s);
  if (!nearest) throw new AemetError(`No climate station near ${place.name}.`);
  return describeStation(
    nearest.item.indicativo,
    nearest.item.nombre,
    nearest.distance,
    place.name,
  );
}

function describeStation(idema: string, name: string, distance: number, place: string) {
  return { idema, label: `${name} (${idema}), ${distance.toFixed(1)} km from ${place}` };
}

function pick<T extends string>(input: string, map: Record<string, T>, label: string): T {
  const found = lookup(input, map);
  if (found) return found;
  throw new AemetError(
    `No ${label} matches "${input}". Expected one of ${Object.keys(map).join(", ")}, or its code.`,
  );
}

function lookup<T extends string>(input: string, map: Record<string, T>): T | undefined {
  const query = normalizePlace(input);
  const key = PLACE_ALIASES[query] ?? query;
  return Object.entries(map).find(
    ([name, code]) => normalizePlace(name) === key || code === input,
  )?.[1];
}
