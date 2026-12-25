import type { RequestOptions } from "../../transport.js";
import { assertOneOf } from "../../utils/assert.js";
import { Resource, type FileUrl } from "../base.js";
import {
  FIRE_RISK_AREAS,
  type FireRiskArea,
  type FireRiskDay,
  type FireRiskImage,
} from "./types.js";

const LABEL = "Fire risk map";
const DAYS: readonly FireRiskDay[] = [1, 2, 3, 4, 5, 6, 7];

export class FiresResource extends Resource {
  async estimatedRiskUrl(area: FireRiskArea, options: RequestOptions = {}): Promise<FileUrl> {
    return this.fileUrl(estimatedEndpoint(area), LABEL, options);
  }

  async estimatedRiskImage(
    area: FireRiskArea,
    options: RequestOptions = {},
  ): Promise<FireRiskImage> {
    return this.file(estimatedEndpoint(area), LABEL, options);
  }

  async forecastRiskUrl(
    day: FireRiskDay,
    area: FireRiskArea,
    options: RequestOptions = {},
  ): Promise<FileUrl> {
    return this.fileUrl(forecastEndpoint(day, area), LABEL, options);
  }

  async forecastRiskImage(
    day: FireRiskDay,
    area: FireRiskArea,
    options: RequestOptions = {},
  ): Promise<FireRiskImage> {
    return this.file(forecastEndpoint(day, area), LABEL, options);
  }
}

function estimatedEndpoint(area: FireRiskArea): string {
  assertOneOf(area, Object.values(FIRE_RISK_AREAS), "fire risk area");
  return `/incendios/mapasriesgo/estimado/area/${area}`;
}

function forecastEndpoint(day: FireRiskDay, area: FireRiskArea): string {
  assertOneOf(day, DAYS, "fire risk day");
  assertOneOf(area, Object.values(FIRE_RISK_AREAS), "fire risk area");
  return `/incendios/mapasriesgo/previsto/dia/${day}/area/${area}`;
}
