import { AemetError, AemetInvalidResponseError } from "../errors.js";
import { envelopeErrorIn, type RequestOptions, type Transport } from "../transport.js";
import { imageContentType } from "../utils/image.js";

const MAX_ERROR_BYTES = 2048;

export interface FileUrl {
  url: string;
  metadataUrl?: string;
}

export interface DownloadedFile extends FileUrl {
  contentType: string;
  bytes: Uint8Array;
}

export abstract class Resource {
  protected readonly transport: Transport;

  constructor(transport: Transport) {
    this.transport = transport;
  }

  protected async fileUrl(
    endpoint: string,
    label: string,
    options: RequestOptions,
  ): Promise<FileUrl> {
    const envelope = await this.transport.requestEnvelope(endpoint, options);
    if (!envelope.datos) {
      throw new AemetInvalidResponseError(`${label} envelope is missing \`datos\` URL.`, {
        description: envelope.descripcion,
        status: envelope.estado,
      });
    }
    return envelope.metadatos
      ? { url: envelope.datos, metadataUrl: envelope.metadatos }
      : { url: envelope.datos };
  }

  protected async file(
    endpoint: string,
    label: string,
    options: RequestOptions,
  ): Promise<DownloadedFile> {
    const source = await this.fileUrl(endpoint, label, options);
    const response = await this.transport.fetchExternalRaw(source.url, options.signal);
    if (!response.ok) {
      throw new AemetError(`${label} request failed with status ${response.status}.`, {
        endpoint: source.url,
        status: response.status,
      });
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const error =
      bytes.length <= MAX_ERROR_BYTES
        ? envelopeErrorIn(new TextDecoder().decode(bytes), source.url)
        : undefined;
    if (error) throw error;
    return {
      ...source,
      contentType:
        imageContentType(bytes) ??
        response.headers.get("content-type") ??
        "application/octet-stream",
      bytes,
    };
  }
}
