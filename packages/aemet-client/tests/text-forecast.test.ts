import { describe, expect, it } from "vitest";
import { MemoryCacheAdapter } from "../src/cache/index.js";
import { AemetClient } from "../src/client.js";
import { AemetError } from "../src/errors.js";
import { AVALANCHE_AREAS } from "../src/resources/mountain/index.js";
import { FORECAST_PROVINCES, FORECAST_REGIONS } from "../src/resources/prediction/index.js";
import { clientServing, json, latin } from "./helpers/aemet.js";

const PROVINCE_TEXT = [
  "AGENCIA ESTATAL DE METEOROLOGÍA",
  "PREDICCIÓN PARA LA PROVINCIA DE LA RIOJA",
  "DÍA 5 DE DICIEMBRE DE 2026 A LAS 07:05 HORA OFICIAL",
  "PREDICCIÓN VÁLIDA PARA EL SÁBADO 5",
  "",
  "LA RIOJA",
  "Poco nuboso.",
  "",
].join("\r\r\n");

const AVALANCHE_TEXT = [
  "",
  "Agencia Estatal de Meteorología",
  "",
  "Información nivológica para Pirineo Navarro",
  "Valido fuera de pistas de esquí balizadas y abiertas",
  "",
  "Día 25 de diciembre de 2026 a las 17:06 hora oficial",
  "",
  "Información válida hasta las 24 horas del sábado, día 26",
].join("\n");

describe("text forecasts", () => {
  it("parses title, issue time and validity from a Latin-1 bulletin", async () => {
    const { client, paths } = clientServing(latin(PROVINCE_TEXT));
    const forecast = await client.prediction.provincial(FORECAST_PROVINCES.laRioja, "hoy");
    expect(paths).toEqual(["/prediccion/provincia/hoy/26"]);
    expect(forecast.title).toBe("PREDICCIÓN PARA LA PROVINCIA DE LA RIOJA");
    expect(forecast.issuedAt).toBe("2026-12-05T07:05");
    expect(forecast.validity).toBe("PARA EL SÁBADO 5");
    expect(forecast.text).not.toContain("\r");
    expect(forecast.text.endsWith("Poco nuboso.")).toBe(true);
  });

  it("builds the national, regional and issue date routes", async () => {
    const { client, paths } = clientServing(latin(PROVINCE_TEXT));
    await client.prediction.national("tendencia");
    await client.prediction.regional(FORECAST_REGIONS.aragon, "medioplazo");
    await client.prediction.national("hoy", { issuedOn: "2026-12-04" });
    expect(paths).toEqual([
      "/prediccion/nacional/tendencia",
      "/prediccion/ccaa/medioplazo/arn",
      "/prediccion/nacional/hoy/elaboracion/2026-12-04",
    ]);
  });

  it("rejects periods and areas AEMET does not serve", async () => {
    const { client, paths } = clientServing(latin(PROVINCE_TEXT));
    await expect(client.prediction.national("ayer" as "hoy")).rejects.toBeInstanceOf(AemetError);
    await expect(
      client.prediction.regional("rio", "tendencia" as "medioplazo"),
    ).rejects.toBeInstanceOf(AemetError);
    await expect(client.prediction.provincial("35" as "351", "hoy")).rejects.toBeInstanceOf(
      AemetError,
    );
    expect(paths).toEqual([]);
  });

  it("keeps the whole text when the bulletin has no recognisable header", async () => {
    const { client } = clientServing(latin("Texto suelto"));
    expect(await client.prediction.national("hoy")).toEqual({
      title: "Texto suelto",
      text: "Texto suelto",
    });
  });

  it("reads the avalanche bulletin", async () => {
    const { client, paths } = clientServing(latin(AVALANCHE_TEXT));
    const bulletin = await client.mountain.avalanche(AVALANCHE_AREAS.pirineoNavarroYAragones);
    expect(paths).toEqual(["/prediccion/especifica/nivologica/1"]);
    expect(bulletin.title).toBe("Información nivológica para Pirineo Navarro");
    expect(bulletin.issuedAt).toBe("2026-12-25T17:06");
    expect(bulletin.validity).toBe("hasta las 24 horas del sábado, día 26");
  });

  it("caches text responses", async () => {
    let calls = 0;
    const client = new AemetClient({
      apiKey: "k",
      cache: { adapter: new MemoryCacheAdapter(), ttl: 60 },
      fetch: async (url) => {
        calls += 1;
        return url === "https://aemet.test/datos"
          ? new Response("AGENCIA")
          : Response.json({ descripcion: "exito", estado: 200, datos: "https://aemet.test/datos" });
      },
    });
    await client.prediction.national("hoy");
    await client.prediction.national("hoy");
    expect(calls).toBe(2);
  });
});

describe("uvIndex", () => {
  it("returns the cities of the requested day", async () => {
    const payload = {
      FECHA_ELABORACION: "2026-12-25T02:52:01",
      FECHA_MOD: "2026-12-24T12:00:00",
      FECHA_VALIDEZ: "2026-12-26T12:00:00",
      CIUDAD: [{ id: "26089", valor: "Logroño", uv: "1", canarias: "0" }],
    };
    const { client, paths } = clientServing(json(payload));
    expect(await client.prediction.uvIndex(1)).toEqual(payload);
    expect(paths).toEqual(["/prediccion/especifica/uvi/1"]);
    await expect(client.prediction.uvIndex(5 as 4)).rejects.toBeInstanceOf(AemetError);
  });
});
