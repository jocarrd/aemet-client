import { AemetError } from "../../errors.js";
import type { RequestOptions } from "../../transport.js";
import { Resource, type FileUrl } from "../base.js";
import { REGIONAL_RADARS, type RadarImage, type RegionalRadarCode } from "./types.js";

const REGIONAL = new Set<string>(Object.values(REGIONAL_RADARS));
const LABEL = "Radar image";

export class RadarResource extends Resource {
  async nationalUrl(options: RequestOptions = {}): Promise<FileUrl> {
    return this.fileUrl("/red/radar/nacional", LABEL, options);
  }

  async regionalUrl(code: RegionalRadarCode, options: RequestOptions = {}): Promise<FileUrl> {
    assertRegional(code);
    return this.fileUrl(`/red/radar/regional/${code.toLowerCase()}`, LABEL, options);
  }

  async nationalImage(options: RequestOptions = {}): Promise<RadarImage> {
    return this.file("/red/radar/nacional", LABEL, options);
  }

  async regionalImage(code: RegionalRadarCode, options: RequestOptions = {}): Promise<RadarImage> {
    assertRegional(code);
    return this.file(`/red/radar/regional/${code.toLowerCase()}`, LABEL, options);
  }
}

function assertRegional(code: string): void {
  if (!REGIONAL.has(code.toLowerCase())) {
    throw new AemetError(
      `Invalid regional radar code: ${JSON.stringify(code)}. Expected one of ${[...REGIONAL].join(", ")}.`,
    );
  }
}
