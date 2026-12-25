export const OZONE_PROFILE_STATIONS = {
  peninsula: "peninsula",
  canarias: "canarias",
} as const;

export type OzoneProfileStation =
  (typeof OZONE_PROFILE_STATIONS)[keyof typeof OZONE_PROFILE_STATIONS];

export interface OzoneStationValue {
  name: string;
  idema: string;
  ozone?: number;
}

export interface OzoneTotals {
  date?: string;
  stations: OzoneStationValue[];
}

export interface OzoneProfileLevel {
  elapsedSeconds: number;
  pressure: number;
  height: number;
  temperature: number;
  humidity: number;
  virtualTemperature: number;
  dewPointDepression: number;
  lapseRate: number;
  ascentRate: number;
  ozonePartialPressure: number;
  sondeTemperature: number;
}

export interface OzoneProfile {
  station: OzoneProfileStation;
  launchedAt?: string;
  integratedOzone?: number;
  residualOzone?: number;
  levels: OzoneProfileLevel[];
}
