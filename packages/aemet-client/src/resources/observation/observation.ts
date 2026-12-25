import type { RequestOptions } from "../../transport.js";
import { readArchive } from "../../utils/archive.js";
import { assertIdema, assertOneOf } from "../../utils/assert.js";
import { Resource } from "../base.js";
import {
  MESSAGE_TYPES,
  toMessageFiles,
  type MessageType,
  type ObservationMessageFile,
} from "./messages.js";
import type { IdemaCode, StationObservation } from "./types.js";

export class ObservationResource extends Resource {
  async allStations(options: RequestOptions = {}): Promise<StationObservation[]> {
    const { data } = await this.transport.request<StationObservation[]>(
      "/observacion/convencional/todas",
      options,
    );
    return data;
  }

  async station(idema: IdemaCode, options: RequestOptions = {}): Promise<StationObservation[]> {
    assertIdema(idema);
    const { data } = await this.transport.request<StationObservation[]>(
      `/observacion/convencional/datos/estacion/${idema}`,
      options,
    );
    return data;
  }
  async messages(
    type: MessageType,
    options: RequestOptions = {},
  ): Promise<ObservationMessageFile[]> {
    assertOneOf(type, Object.values(MESSAGE_TYPES), "message type");
    const { bytes } = await this.file(
      `/observacion/convencional/mensajes/tipomensaje/${type}`,
      "Observation messages",
      options,
    );
    return toMessageFiles(await readArchive(bytes));
  }
}
