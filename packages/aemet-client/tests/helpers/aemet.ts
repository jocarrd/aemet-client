import { AemetClient } from "../../src/client.js";
import type { FetchLike } from "../../src/transport.js";

export interface Payload {
  body: string | Uint8Array;
  contentType?: string;
}

export function latin(text: string): Payload {
  return {
    body: Uint8Array.from(text, (char) => char.charCodeAt(0)),
    contentType: "text/plain;charset=ISO-8859-15",
  };
}

export function json(value: unknown): Payload {
  return { body: JSON.stringify(value), contentType: "application/json" };
}

export function clientServing(payload: Payload): { client: AemetClient; paths: string[] } {
  const paths: string[] = [];
  const fetch: FetchLike = async (url) => {
    if (url === "https://aemet.test/datos") {
      return new Response(payload.body as BodyInit, {
        headers: { "content-type": payload.contentType ?? "application/octet-stream" },
      });
    }
    paths.push(decodeURI(new URL(url).pathname.replace("/opendata/api", "")));
    return Response.json({
      descripcion: "exito",
      estado: 200,
      datos: "https://aemet.test/datos",
    });
  };
  return { client: new AemetClient({ apiKey: "k", fetch, retryBaseDelayMs: 1 }), paths };
}
