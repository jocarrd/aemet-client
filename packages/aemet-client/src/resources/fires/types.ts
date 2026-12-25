import type { DownloadedFile } from "../base.js";

export const FIRE_RISK_AREAS = {
  peninsula: "p",
  canarias: "c",
} as const;

export type FireRiskArea = (typeof FIRE_RISK_AREAS)[keyof typeof FIRE_RISK_AREAS];

export type FireRiskDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type FireRiskImage = DownloadedFile;
