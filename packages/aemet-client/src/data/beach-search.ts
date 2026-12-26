import { BEACHES, type Beach } from "./beaches.js";

const BEACH_WORDS = new Set([
  "playa",
  "playas",
  "platja",
  "platges",
  "praia",
  "praias",
  "hondartza",
]);
const LINK_WORDS = new Set(["de", "del", "dels", "d", "da", "do"]);
const ARTICLES = new Set(["la", "el", "las", "los", "les", "lo", "l", "a", "o"]);

const BEACH_CODE_RE = /^\d{7}$/;

export function findBeaches(query: string, place?: string): Beach[] {
  const input = query.trim();
  if (BEACH_CODE_RE.test(input)) return BEACHES.filter((b) => b.id === input);
  const [name = "", ...rest] = input.split(",").map((part) => part.trim());
  const scope = place?.trim() || rest.join(", ");
  if (!normalize(name) && !normalize(scope)) return [];
  if (scope) return matchByName(findBeachesByPlace(scope), name);
  const matches = matchByName(BEACHES, name);
  return matches.length > 0 ? matches : findBeachesByPlace(name);
}

function matchByName(pool: readonly Beach[], name: string): Beach[] {
  const variants = queryVariants(name);
  if (variants.length === 0) return [...pool];
  for (const query of variants) {
    const tiers = [
      pool.filter((b) => normalize(b.name) === query),
      pool.filter((b) => aliases(b.name).includes(query)),
      pool.filter((b) => normalize(b.name).startsWith(query)),
      pool.filter((b) => normalize(b.name).includes(query)),
    ];
    const hit = tiers.find((tier) => tier.length > 0);
    if (hit) return hit;
  }
  return [];
}

function queryVariants(name: string): string[] {
  const tokens = name
    .split(/\s+/)
    .map((token) => normalize(token))
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return [];

  const variants = [tokens.join("")];
  let start = 0;
  while (start < tokens.length - 1 && BEACH_WORDS.has(tokens[start]!)) start++;
  while (start < tokens.length - 1 && LINK_WORDS.has(tokens[start]!)) start++;
  variants.push(tokens.slice(start).join(""));

  while (
    start < tokens.length - 1 &&
    (ARTICLES.has(tokens[start]!) || LINK_WORDS.has(tokens[start]!))
  ) {
    start++;
  }
  variants.push(tokens.slice(start).join(""));

  return [...new Set(variants)];
}

function aliases(name: string): string[] {
  return name
    .split(/[/-]/)
    .map((part) => normalize(part))
    .filter((part) => part.length > 0);
}

export function findBeachesByPlace(place: string): Beach[] {
  const target = normalize(place);
  if (!target) return [];
  const tiers = [
    BEACHES.filter((b) => normalize(b.municipality) === target),
    BEACHES.filter((b) => normalize(b.municipality).includes(target)),
    BEACHES.filter((b) => normalize(b.province).includes(target)),
  ];
  return tiers.find((tier) => tier.length > 0) ?? [];
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
