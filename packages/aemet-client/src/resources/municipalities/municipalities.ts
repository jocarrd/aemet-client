import type { RequestOptions } from "../../transport.js";
import { assertMunicipio } from "../../utils/assert.js";
import { Resource } from "../base.js";
import type { MunicipalityRecord } from "./types.js";

export class MunicipalitiesResource extends Resource {
  async all(options: RequestOptions = {}): Promise<MunicipalityRecord[]> {
    const { data } = await this.transport.request<MunicipalityRecord[]>(
      "/maestro/municipios",
      options,
    );
    return data;
  }

  async get(municipio: string, options: RequestOptions = {}): Promise<MunicipalityRecord[]> {
    assertMunicipio(municipio);
    const { data } = await this.transport.request<MunicipalityRecord[]>(
      `/maestro/municipio/id${municipio}`,
      options,
    );
    return data;
  }
}
