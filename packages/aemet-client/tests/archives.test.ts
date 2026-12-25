import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { AemetError, AemetInvalidResponseError } from "../src/errors.js";
import { CAP_SAMPLE_XML } from "./fixtures/cap-sample.js";
import { clientServing } from "./helpers/aemet.js";
import { buildTar, type TarFile } from "./helpers/tar.js";

const gzip = (files: TarFile[]) => new Uint8Array(gzipSync(buildTar(files)));

const BULK_FORECAST = JSON.stringify({
  root: {
    id: "26089",
    version: "1.0",
    elaborado: "2026-12-25T21:03:08",
    nombre: "LogroÃ±o",
    provincia: "La Rioja",
    prediccion: { dia: [{ fecha: "2026-12-26", temperatura: { maxima: "17", minima: "4" } }] },
  },
});

describe("bulk municipal forecasts", () => {
  it("indexes the archive by municipality and repairs the encoding", async () => {
    const { client, paths } = clientServing({
      body: gzip([
        { name: "localidad_26089.json", content: BULK_FORECAST },
        { name: "leeme.txt", content: "x" },
      ]),
    });
    const files = await client.prediction.municipalDailyAll();
    expect(paths).toEqual(["/prediccion/especifica/municipio/diaria/todos"]);
    expect(files.map((f) => f.municipio)).toEqual(["26089"]);
    const forecast = files[0]!.read();
    expect(forecast.nombre).toBe("Logroño");
    expect(forecast.prediccion.dia[0]?.temperatura.maxima).toBe("17");
  });

  it("reads the hourly archive", async () => {
    const { client, paths } = clientServing({
      body: gzip([{ name: "localidad_h_26089.json", content: BULK_FORECAST }]),
    });
    const files = await client.prediction.municipalHourlyAll();
    expect(paths).toEqual(["/prediccion/especifica/municipio/horaria/todos"]);
    expect(files[0]?.municipio).toBe("26089");
  });

  it("names the broken file when an entry is not JSON", async () => {
    const { client } = clientServing({
      body: gzip([{ name: "localidad_26089.json", content: "{" }]),
    });
    const [file] = await client.prediction.municipalDailyAll();
    expect(() => file!.read()).toThrow(AemetInvalidResponseError);
    expect(() => file!.read()).toThrow(/localidad_26089\.json/);
  });
});

describe("observation messages", () => {
  it("lists the message files and parses them on demand", async () => {
    const document = { messages: [[{ key: "stationNumber", value: 27 }]] };
    const { client, paths } = clientServing({
      body: gzip([
        { name: "2026122422_ISNA01_LEMM.json", content: JSON.stringify(document) },
        { name: "2026122422_ISNA01_LEMM.bufr", content: "BUFR" },
      ]),
    });
    const files = await client.observation.messages("synop");
    expect(paths).toEqual(["/observacion/convencional/mensajes/tipomensaje/synop"]);
    expect(files.map((f) => f.filename)).toEqual(["2026122422_ISNA01_LEMM.json"]);
    expect(files[0]!.read()).toEqual(document);
    await expect(client.observation.messages("metar" as "synop")).rejects.toBeInstanceOf(
      AemetError,
    );
  });
});

describe("warnings archive", () => {
  const inner = gzip([
    { name: "Z_CAP_C_LEMM_20261221225001_AFAZ645501COCO2408.xml", content: CAP_SAMPLE_XML },
    { name: "Z_CAP_C_LEMM_20261221225001_AFAZ765501COCO2408.xml", content: CAP_SAMPLE_XML },
  ]);

  it("opens the nested archives lazily and filters by file name", async () => {
    const { client, paths } = clientServing({
      body: buildTar([{ name: "Z_CAP_C_LEMM_20261222072714_AFAE.gz", content: inner }]),
    });
    const [file, ...rest] = await client.warnings.archive("2026-12-22", "2026-12-23");
    expect(paths).toEqual([
      "/avisos_cap/archivo/fechaini/2026-12-22T00:00:00UTC/fechafin/2026-12-23T23:59:59UTC",
    ]);
    expect(rest).toEqual([]);
    expect(file?.issuedAt).toBe("2026-12-22T07:27:14Z");
    expect(await file!.read()).toHaveLength(2);
    const filtered = await file!.read((name) => name.includes("_AFAZ76"));
    expect(filtered.map((d) => d.filename)).toEqual([
      "Z_CAP_C_LEMM_20261221225001_AFAZ765501COCO2408.xml",
    ]);
  });

  it("rejects inverted ranges and dates before the archive starts", async () => {
    const { client, paths } = clientServing({ body: "" });
    await expect(client.warnings.archive("2026-12-23", "2026-12-22")).rejects.toBeInstanceOf(
      AemetError,
    );
    await expect(client.warnings.archive("2018-06-17", "2018-06-20")).rejects.toThrow(/2018-06-18/);
    expect(paths).toEqual([]);
  });
});
