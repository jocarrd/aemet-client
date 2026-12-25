import type { RequestOptions } from "../../transport.js";
import { Resource, type FileUrl } from "../base.js";
import type { LightningImage } from "./types.js";

const ENDPOINT = "/red/rayos/mapa";
const LABEL = "Lightning map";

export class LightningResource extends Resource {
  async mapUrl(options: RequestOptions = {}): Promise<FileUrl> {
    return this.fileUrl(ENDPOINT, LABEL, options);
  }

  async mapImage(options: RequestOptions = {}): Promise<LightningImage> {
    return this.file(ENDPOINT, LABEL, options);
  }
}
