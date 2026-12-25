import { describe, expect, it } from "vitest";
import { AemetError } from "../src/errors.js";
import { clientServing, json, latin } from "./helpers/aemet.js";

const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);

const PROFILE = [
  "Started at      16 December 2026 10:53 UTC",
  "Integrated Ozone [DU]: 232.4822",
  "Residual Ozone   [DU]: 26.61407",
  "   Time Pressure   Height  Temperature  RH    VirtT   DPD  LRate AscRate O3 [mPa] and Tb [C]",
  " min  s      hPa      gpm     deg C      %       C     C    C/km     m/sO3 [mPa] and Tb [C]",
  "   0  0    952.2      640       5.7     69      6.5   5.2    0.0     0.0  1.08 23.68 ",
  "   1  4    940.1      741      -5.4     72      6.2   4.7  300.0     5.2  1.12 23.73 ",
].join("\r\n");

const RADIATION = [
  '"RADIACION SOLAR"',
  '"24-12-26"',
  '"Estación";"Indicativo";"Tipo";"11";"12";"SUMA";"Tipo";"4.5";"5";"SUMA";"Tipo";"1";"SUMA"',
  '"Logroño";"9170";"GL";"84";"116";"734";"UVB";"0";"2";"614";"IR";"";""',
  '"Albacete";"8178D";"GL";"";"";"";"UVB";"";"";"";"IR";"90";"2177"',
].join("\r\n");

describe("LightningResource", () => {
  it("recognises the image even though AEMET labels it as JSON", async () => {
    const { client, paths } = clientServing({
      body: GIF,
      contentType: "application/json;charset=UTF-8",
    });
    const image = await client.lightning.mapImage();
    expect(paths).toEqual(["/red/rayos/mapa"]);
    expect(image.contentType).toBe("image/gif");
    expect(image.bytes).toEqual(GIF);
    expect((await client.lightning.mapUrl()).url).toBe("https://aemet.test/datos");
  });
});

describe("FiresResource", () => {
  it("serves the estimate and the forecast", async () => {
    const { client, paths } = clientServing({ body: PNG, contentType: "image/png" });
    await client.fires.estimatedRiskUrl("p");
    await client.fires.forecastRiskUrl(7, "c");
    expect((await client.fires.estimatedRiskImage("c")).contentType).toBe("image/png");
    expect((await client.fires.forecastRiskImage(1, "p")).bytes).toEqual(PNG);
    expect(paths).toEqual([
      "/incendios/mapasriesgo/estimado/area/p",
      "/incendios/mapasriesgo/previsto/dia/7/area/c",
      "/incendios/mapasriesgo/estimado/area/c",
      "/incendios/mapasriesgo/previsto/dia/1/area/p",
    ]);
    await expect(client.fires.estimatedRiskUrl("b" as "p")).rejects.toBeInstanceOf(AemetError);
    await expect(client.fires.forecastRiskUrl(8 as 7, "p")).rejects.toBeInstanceOf(AemetError);
  });
});

describe("MunicipalitiesResource", () => {
  it("prefixes the INE code the way AEMET expects", async () => {
    const record = { id: "id26089", nombre: "Logroño", num_hab: "151962" };
    const { client, paths } = clientServing(json([record]));
    expect(await client.municipalities.get("26089")).toEqual([record]);
    expect(await client.municipalities.all()).toEqual([record]);
    expect(paths).toEqual(["/maestro/municipio/id26089", "/maestro/municipios"]);
    await expect(client.municipalities.get("id26089")).rejects.toBeInstanceOf(AemetError);
  });
});

describe("OzoneResource", () => {
  it("leaves out the value of stations that did not report", async () => {
    const text =
      '"CAPA DE OZONO"\r\n"24-12-26"\r\n"Estación";"Indicativo";"OZONO"\r\n"Izaña";"C430E";"265"\r\n"Murcia";"7178I";""\r\n';
    const { client } = clientServing(latin(text));
    expect(await client.ozone.totals()).toEqual({
      date: "2026-12-24",
      stations: [
        { name: "Izaña", idema: "C430E", ozone: 265 },
        { name: "Murcia", idema: "7178I" },
      ],
    });
  });

  it("parses the sonde header and its levels", async () => {
    const { client, paths } = clientServing(latin(PROFILE));
    const profile = await client.ozone.profile("peninsula");
    expect(paths).toEqual(["/red/especial/perfilozono/estacion/peninsula"]);
    expect(profile).toMatchObject({
      launchedAt: "2026-12-16T10:53:00Z",
      integratedOzone: 232.4822,
      residualOzone: 26.61407,
    });
    expect(profile.levels).toHaveLength(2);
    expect(profile.levels[1]).toMatchObject({
      elapsedSeconds: 64,
      pressure: 940.1,
      height: 741,
      temperature: -5.4,
      ozonePartialPressure: 1.12,
      sondeTemperature: 23.73,
    });
    await expect(client.ozone.profile("madrid" as "peninsula")).rejects.toBeInstanceOf(AemetError);
  });
});

describe("RadiationResource", () => {
  it("splits the repeated column groups and drops the empty ones", async () => {
    const { client, paths } = clientServing(latin(RADIATION));
    const report = await client.radiation.daily();
    expect(paths).toEqual(["/red/especial/radiacion"]);
    expect(report.date).toBe("2026-12-24");
    expect(report.stations[0]).toEqual({
      name: "Logroño",
      idema: "9170",
      series: {
        global: {
          unit: "10 kJ/m2",
          total: 734,
          readings: [
            { hour: 11, value: 84 },
            { hour: 12, value: 116 },
          ],
        },
        ultraviolet: {
          unit: "J/m2",
          total: 614,
          readings: [
            { hour: 4.5, value: 0 },
            { hour: 5, value: 2 },
          ],
        },
      },
    });
    expect(Object.keys(report.stations[1]!.series)).toEqual(["infrared"]);
  });
});
