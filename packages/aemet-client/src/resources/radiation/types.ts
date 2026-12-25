export type RadiationType = "global" | "diffuse" | "direct" | "ultraviolet" | "infrared";

export interface RadiationReading {
  hour: number;
  value: number;
}

export interface RadiationSeries {
  unit: "10 kJ/m2" | "J/m2";
  total?: number;
  readings: RadiationReading[];
}

export interface RadiationStation {
  name: string;
  idema: string;
  series: Partial<Record<RadiationType, RadiationSeries>>;
}

export interface RadiationReport {
  date?: string;
  stations: RadiationStation[];
}
