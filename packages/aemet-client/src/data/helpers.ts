import { findNearest, findNearestN, type GeoPoint, type NearestMatch } from "../utils/geo.js";
import { MUNICIPALITIES } from "./municipalities.js";
import type { Municipality } from "./types.js";

const ARTICLE_RE = /^(?:(?:el|la|los|las|els|les|es|sa|ses|o|a|os|as) |l')/;

export function findNearestMunicipality(target: GeoPoint): NearestMatch<Municipality> | undefined {
  return findNearest(target, MUNICIPALITIES, (m) => ({ lat: m.lat, lon: m.lon }));
}

export function findNearestMunicipalities(
  target: GeoPoint,
  n: number,
): NearestMatch<Municipality>[] {
  return findNearestN(target, MUNICIPALITIES, (m) => ({ lat: m.lat, lon: m.lon }), n);
}

export function findMunicipalityByCode(ineCode: string): Municipality | undefined {
  return MUNICIPALITIES.find((m) => m.ineCode === ineCode);
}

export function findMunicipalitiesByName(name: string, limit = 20): Municipality[] {
  const needle = normalize(name);
  if (!needle) return [];
  const results: Array<{ municipality: Municipality; score: number }> = [];
  for (const m of MUNICIPALITIES) {
    const score = Math.max(...[m.name, ...(m.aliases ?? [])].map((n) => matchScore(n, needle)));
    if (score > 0) results.push({ municipality: m, score });
  }
  results.sort(
    (a, b) =>
      b.score - a.score ||
      (b.municipality.population ?? 0) - (a.municipality.population ?? 0) ||
      a.municipality.name.localeCompare(b.municipality.name),
  );
  return results.slice(0, limit).map((r) => r.municipality);
}

export function findMunicipalitiesByProvince(provinceCode: string): Municipality[] {
  if (!/^\d{2}$/.test(provinceCode)) return [];
  return MUNICIPALITIES.filter((m) => m.ineCode.startsWith(provinceCode));
}

function matchScore(name: string, needle: string): number {
  const haystack = normalize(name);
  if (haystack === needle) return 3;
  if (haystack.startsWith(needle) || haystack.replace(ARTICLE_RE, "").startsWith(needle)) return 2;
  return haystack.includes(needle) ? 1 : 0;
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
