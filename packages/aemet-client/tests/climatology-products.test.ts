import { describe, expect, it } from "vitest";
import { AemetError, AemetInvalidResponseError } from "../src/errors.js";
import { clientServing, json } from "./helpers/aemet.js";

describe("climatology products", () => {
  it("asks for every station within the 15 day limit", async () => {
    const { client, paths } = clientServing(json([{ indicativo: "9170" }]));
    await client.climatology.dailyAllStations("2026-11-01", "2026-11-16");
    expect(paths).toEqual([
      "/valores/climatologicos/diarios/datos/fechaini/2026-11-01T00:00:00UTC/fechafin/2026-11-16T00:00:00UTC/todasestaciones",
    ]);
    await expect(client.climatology.dailyAllStations("2026-11-01", "2026-11-17")).rejects.toThrow(
      /15 days/,
    );
  });

  it("reads several stations at once", async () => {
    const { client, paths } = clientServing(json([]));
    await client.climatology.stations(["9170", "3195"]);
    expect(paths).toEqual(["/valores/climatologicos/inventarioestaciones/estaciones/9170,3195"]);
    await expect(client.climatology.stations([])).rejects.toBeInstanceOf(AemetError);
    await expect(client.climatology.stations(["9170", "../x"])).rejects.toBeInstanceOf(AemetError);
  });

  it("reads the station extremes", async () => {
    const { client, paths } = clientServing(json({ indicativo: "9170", temMax: ["223"] }));
    const extremes = await client.climatology.extremes("9170", "T");
    expect(extremes.temMax).toEqual(["223"]);
    expect(paths).toEqual(["/valores/climatologicos/valoresextremos/parametro/T/estacion/9170"]);
    await expect(client.climatology.extremes("9170", "X" as "T")).rejects.toBeInstanceOf(
      AemetError,
    );
  });

  it("downloads the station shapefiles", async () => {
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    const { client, paths } = clientServing({ body: zip, contentType: "application/zip" });
    const file = await client.climatology.stationShapefile("completas");
    expect(file.bytes).toEqual(zip);
    expect(file.contentType).toBe("application/zip");
    expect(paths).toEqual(["/productos/climatologicos/capasshape/completas"]);
  });

  it("pads the periods of the published bulletins", async () => {
    const { client, paths } = clientServing({ body: "%PDF", contentType: "application/pdf" });
    await client.climatology.waterBalance(2026, 3);
    await client.climatology.monthlySummary("2026", 9);
    expect(paths).toEqual([
      "/productos/climatologicos/balancehidrico/2026/03",
      "/productos/climatologicos/resumenclimatologico/nacional/2026/09",
    ]);
    await expect(client.climatology.waterBalance(2026, 37)).rejects.toBeInstanceOf(AemetError);
    await expect(client.climatology.monthlySummary(2026, 0)).rejects.toBeInstanceOf(AemetError);
  });

  it("reports the empty answer AEMET gives for a missing bulletin", async () => {
    const { AemetClient } = await import("../src/client.js");
    const client = new AemetClient({ apiKey: "k", fetch: async () => new Response("") });
    await expect(client.climatology.waterBalance(2026, 33)).rejects.toBeInstanceOf(
      AemetInvalidResponseError,
    );
  });
});
