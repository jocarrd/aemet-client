import { parseJsonFile, repairMojibake } from "../../utils/archive.js";
import type { TarEntry } from "../warnings/tar.js";

export interface BulkPeriodValue {
  periodo?: string;
  valor?: string;
  descripcion?: string;
}

export interface BulkWind {
  periodo?: string;
  direccion?: string;
  velocidad?: string;
}

export interface BulkDailyRange {
  maxima?: string;
  minima?: string;
  dato?: Array<{ hora: string; valor: string }>;
}

export interface BulkDailyDay {
  fecha: string;
  prob_precipitacion: BulkPeriodValue[];
  cota_nieve_prov: BulkPeriodValue[];
  estado_cielo: BulkPeriodValue[];
  viento: BulkWind[];
  racha_max: BulkPeriodValue[];
  temperatura: BulkDailyRange;
  sens_termica: BulkDailyRange;
  humedad_relativa: BulkDailyRange;
  uv_max?: string;
}

export interface BulkHourlyDay {
  fecha: string;
  orto?: string;
  ocaso?: string;
  estado_cielo: BulkPeriodValue[];
  precipitacion: BulkPeriodValue[];
  prob_precipitacion: BulkPeriodValue[];
  prob_tormenta: BulkPeriodValue[];
  nieve: BulkPeriodValue[];
  prob_nieve: BulkPeriodValue[];
  temperatura: BulkPeriodValue[];
  sens_termica: BulkPeriodValue[];
  humedad_relativa: BulkPeriodValue[];
  viento: BulkWind[];
  racha_max: BulkPeriodValue[];
}

export interface BulkForecast<Day> {
  id: string;
  version: string;
  elaborado: string;
  nombre: string;
  provincia: string;
  prediccion: { dia: Day[] };
}

export interface BulkForecastFile<Day> {
  municipio: string;
  filename: string;
  read(): BulkForecast<Day>;
}

const FILENAME_RE = /(\d{5})\.json$/;

export function toBulkForecastFiles<Day>(entries: TarEntry[]): BulkForecastFile<Day>[] {
  const files: BulkForecastFile<Day>[] = [];
  for (const entry of entries) {
    const municipio = FILENAME_RE.exec(entry.name)?.[1];
    if (!municipio) continue;
    files.push({
      municipio,
      filename: entry.name,
      read: () => readForecast<Day>(entry),
    });
  }
  return files;
}

function readForecast<Day>(entry: TarEntry): BulkForecast<Day> {
  const { root } = parseJsonFile<{ root: BulkForecast<Day> }>(entry);
  return {
    id: root.id,
    version: root.version,
    elaborado: root.elaborado,
    nombre: repairMojibake(root.nombre),
    provincia: repairMojibake(root.provincia),
    prediccion: root.prediccion,
  };
}
