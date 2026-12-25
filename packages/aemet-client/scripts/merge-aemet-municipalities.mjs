#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const file = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "data",
  "municipalities.json",
);

const NAME_FIXES = {
  "08302": "Vilanova del Camí",
  17048: "Castell-Platja d'Aro",
  23090: "Torres",
  41023: "Cantillana",
  46257: "Villanueva de Castellón",
};
const EXTRA = [{ ineCode: "15902", name: "Oza-Cesuras", lat: 43.21611, lon: -8.18556 }];
const MERGED_AWAY = new Set(["36011", "36012"]);
const MISSING_IN_REGISTER = new Set(["18077", "18106"]);
const FIRST_MODERN_CODE = 900;
const MAX_COORDINATE_GAP = 0.2;

const apiKey = process.env.AEMET_API_KEY;
if (!apiKey) throw new Error("AEMET_API_KEY is required to read AEMET's municipality register.");

const register = await fetchRegister();
const official = new Map(register.map((r) => [r.id.replace(/^id/, ""), r]));
const current = new Map(
  JSON.parse(readFileSync(file, "utf8"))
    .concat(EXTRA)
    .map((m) => [m.ineCode, m]),
);

const codes = [...new Set([...current.keys(), ...official.keys()])]
  .filter((code) => !MERGED_AWAY.has(code))
  .filter(
    (code) =>
      official.has(code) ||
      MISSING_IN_REGISTER.has(code) ||
      Number(code.slice(2)) >= FIRST_MODERN_CODE,
  )
  .sort();

const merged = codes.map((code) => {
  const known = current.get(code);
  const record = official.get(code);
  if (!record) return { ineCode: code, name: known.name, lat: known.lat, lon: known.lon };
  const names = officialNames(record.nombre);
  const name = NAME_FIXES[code] ?? known?.name ?? names[0];
  const aliases = names.filter((n) => normalize(n) !== normalize(name));
  const point = { lat: round(record.latitud_dec), lon: round(record.longitud_dec) };
  const misplaced =
    !known ||
    Math.abs(known.lat - point.lat) > MAX_COORDINATE_GAP ||
    Math.abs(known.lon - point.lon) > MAX_COORDINATE_GAP;
  return {
    ineCode: code,
    name,
    ...(misplaced ? point : { lat: known.lat, lon: known.lon }),
    ...(aliases.length > 0 ? { aliases } : {}),
    population: Number(record.num_hab),
  };
});

writeFileSync(file, `[\n${merged.map((m) => JSON.stringify(m)).join(",\n")}\n]\n`);
console.log(`Wrote ${merged.length} municipalities to ${file}`);

async function fetchRegister() {
  const envelope = await fetch("https://opendata.aemet.es/opendata/api/maestro/municipios", {
    headers: { api_key: apiKey, accept: "application/json" },
  }).then((r) => r.json());
  if (!envelope.datos) throw new Error(`AEMET answered: ${envelope.descripcion}`);
  const bytes = await fetch(envelope.datos).then((r) => r.arrayBuffer());
  return JSON.parse(new TextDecoder("iso-8859-15").decode(bytes));
}

function officialNames(value) {
  return value.split("/").map((part) => {
    const match = /^(.*), (\S+)$/.exec(part.trim());
    if (!match) return part.trim();
    const [, base, article] = match;
    const lead = article[0].toUpperCase() + article.slice(1);
    return lead.endsWith("'") ? `${lead}${base}` : `${lead} ${base}`;
  });
}

function normalize(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function round(value) {
  return Math.round(Number(value) * 1e5) / 1e5;
}
