import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AemetNotFoundError, type AemetClient } from "aemet-client";
import { createServer } from "../src/server.js";

type Content = { type: string; text?: string; data?: string; mimeType?: string };

async function call(client: unknown, name: string, args: Record<string, unknown> = {}) {
  const { server } = createServer({ client: client as AemetClient });
  const mcp = new Client({ name: "test", version: "0" }, { capabilities: {} });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), mcp.connect(b)]);
  const result = await mcp.callTool({ name, arguments: args });
  const content = result.content as Content[];
  return { isError: result.isError === true, content, text: content[0]?.text ?? "" };
}

const STATIONS = [
  {
    indicativo: "9121X",
    nombre: "HARO",
    provincia: "LA RIOJA",
    altitud: "465",
    indsinop: "",
    latitud: "423432N",
    longitud: "025120W",
  },
  {
    indicativo: "9170",
    nombre: "LOGROÑO, AEROPUERTO",
    provincia: "LA RIOJA",
    altitud: "353",
    indsinop: "",
    latitud: "422708N",
    longitud: "021952W",
  },
];

const months = (value: string) => Array.from({ length: 13 }, () => value);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-26T10:00:00Z"), toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("get_text_forecast", () => {
  const bulletin = (issuedAt: string) => ({ title: "T", issuedAt, text: "Poco nuboso." });

  it("maps a municipality to the forecast of its province", async () => {
    const provincial = vi.fn(async () => bulletin("2026-12-26T07:05"));
    const { text } = await call({ prediction: { provincial } }, "get_text_forecast", {
      place: "Haro",
    });
    expect(provincial).toHaveBeenCalledWith("26", "hoy");
    expect(text).toBe("Poco nuboso.");
  });

  it("flags a bulletin AEMET has not refreshed", async () => {
    const regional = vi.fn(async () => bulletin("2026-12-20T07:48"));
    const { text } = await call({ prediction: { regional } }, "get_text_forecast", {
      place: "Andalucía",
    });
    expect(regional).toHaveBeenCalledWith("and", "hoy");
    expect(text).toContain("out of date");
    expect(text).toContain("6 days ago");
  });

  it("reads the national bulletin without a place", async () => {
    const national = vi.fn(async () => bulletin("2026-12-26T07:05"));
    await call({ prediction: { national } }, "get_text_forecast", { period: "medium_range" });
    expect(national).toHaveBeenCalledWith("medioplazo");
  });

  it.each(["esp", "España", "Spain"])("reads the national bulletin for %s", async (place) => {
    const national = vi.fn(async () => bulletin("2026-12-26T07:05"));
    await call({ prediction: { national } }, "get_text_forecast", { place });
    expect(national).toHaveBeenCalledWith("hoy");
  });

  it("asks for the island and for the community when AEMET needs them", async () => {
    const island = await call({}, "get_text_forecast", { place: "Adeje" });
    expect(island.isError).toBe(true);
    expect(island.text).toContain("island name");
    const community = await call({}, "get_text_forecast", {
      place: "Haro",
      period: "medium_range",
    });
    expect(community.isError).toBe(true);
    expect(community.text).toContain("autonomous communities");
  });
});

describe("get_avalanche_bulletin", () => {
  it("warns when the season is over", async () => {
    const avalanche = vi.fn(async () => ({ title: "T", issuedAt: "2026-05-04", text: "Aludes" }));
    const { text } = await call({ mountain: { avalanche } }, "get_avalanche_bulletin", {
      area: "catalan",
    });
    expect(avalanche).toHaveBeenCalledWith("0");
    expect(text).toContain("out of date");
  });
});

describe("get_uv_index", () => {
  it("uses the nearest city AEMET covers", async () => {
    const uvIndex = vi.fn(async () => ({
      FECHA_ELABORACION: "2026-12-25T02:52:01",
      FECHA_VALIDEZ: "2026-12-26T12:00:00",
      CIUDAD: [
        { id: "41091", valor: "Sevilla", uv: "9", canarias: "0" },
        { id: "26089", valor: "Logroño", uv: "3", canarias: "0" },
      ],
    }));
    const { text } = await call({ prediction: { uvIndex } }, "get_uv_index", {
      location: "Haro",
      day: 1,
    });
    expect(uvIndex).toHaveBeenCalledWith(1);
    expect(text).toContain("3 (moderate)");
    expect(text).toContain("Logroño");
  });
});

describe("get_weather_map", () => {
  const image = { url: "u", contentType: "image/gif", bytes: new Uint8Array([1, 2, 3]) };

  it("returns the map as an image", async () => {
    const regionalImage = vi.fn(async () => image);
    const { content } = await call({ radar: { regionalImage } }, "get_weather_map", {
      product: "radar",
      area: "Zaragoza",
    });
    expect(regionalImage).toHaveBeenCalledWith("za");
    expect(content[1]).toMatchObject({ type: "image", mimeType: "image/gif", data: "AQID" });
  });

  it("separates the fire risk estimate from the forecast", async () => {
    const fires = {
      estimatedRiskImage: vi.fn(async () => image),
      forecastRiskImage: vi.fn(async () => image),
    };
    await call({ fires }, "get_weather_map", { product: "fire_risk" });
    await call({ fires }, "get_weather_map", { product: "fire_risk", area: "Canarias", day: 2 });
    expect(fires.estimatedRiskImage).toHaveBeenCalledWith("p");
    expect(fires.forecastRiskImage).toHaveBeenCalledWith(2, "c");
  });

  it("does not label something else as an image", async () => {
    const mapImage = async () => ({ ...image, contentType: "application/json" });
    const { isError, content } = await call({ lightning: { mapImage } }, "get_weather_map", {
      product: "lightning",
    });
    expect(isError).toBe(true);
    expect(content).toHaveLength(1);
  });

  it("lists the radars when the area is missing", async () => {
    const { isError, text } = await call({}, "get_weather_map", { product: "radar" });
    expect(isError).toBe(true);
    expect(text).toContain("zaragoza");
  });
});

describe("get_station_records", () => {
  it("skips the stations without records", async () => {
    const extremes = vi.fn(async (idema: string) =>
      idema === "9121X"
        ? { rachMax: months(""), dia: months(""), anio: months(""), mes: "" }
        : { rachMax: months("126"), dia: months("25"), anio: months("1989"), mes: "2" },
    );
    const climatology = { stationInventory: async () => STATIONS, extremes };
    const { text } = await call({ climatology }, "get_station_records", {
      location: "Haro",
      variable: "wind",
    });
    expect(text).toContain("LOGROÑO, AEROPUERTO (9170)");
    expect(text).toContain("Year: strongest gust 126 km/h (25 Feb 1989)");
  });

  it("converts tenths of a degree", async () => {
    const extremes = async () => ({
      temMax: months("433"),
      diaMax: months("24"),
      anioMax: months("2023"),
      mesMax: "8",
      temMin: months("-116"),
      diaMin: months("25"),
      anioMin: months("1962"),
      mesMin: "12",
    });
    const climatology = { stationInventory: async () => STATIONS, extremes };
    const { text } = await call({ climatology }, "get_station_records", { location: "Logroño" });
    expect(text).toContain("Year: highest 43.3°C (24 Aug 2023); lowest -11.6°C (25 Dec 1962)");
  });
});

describe("get_daily_extremes", () => {
  const record = (nombre: string, provincia: string, values: Record<string, string>) => ({
    nombre,
    provincia,
    altitud: "100",
    ...values,
  });
  const dailyAllStations = async () => [
    record("A", "HUESCA", { tmax: "10,5", tmin: "-3,0", prec: "Ip", racha: "10,0" }),
    record("B", "AVILA", { tmax: "12,1", tmin: "1,0", prec: "4,2" }),
  ];

  it("ranks the stations and ignores traces of rain", async () => {
    const { text } = await call({ climatology: { dailyAllStations } }, "get_daily_extremes", {
      date: "2026-12-14",
    });
    expect(text).toContain("1. 12.1°C  B");
    expect(text).toContain("1. -3°C  A");
    expect(text).toContain("1. 4.2 mm  B");
    expect(text).not.toContain("mm  A");
    expect(text).toContain("36 km/h  A");
  });

  it("filters by province whatever the accents", async () => {
    const climatology = { dailyAllStations };
    const { text } = await call({ climatology }, "get_daily_extremes", {
      date: "2026-12-14",
      province: "Ávila",
    });
    expect(text).toContain("AVILA (1 stations)");
    expect(text).not.toContain("HUESCA");
  });

  it("explains the delay when AEMET has no data yet", async () => {
    const climatology = {
      dailyAllStations: async () => {
        throw new AemetNotFoundError();
      },
    };
    const { isError, text } = await call({ climatology }, "get_daily_extremes", {
      date: "2026-12-25",
    });
    expect(isError).toBe(true);
    expect(text).toContain("four days late");
  });
});

describe("get_warnings_history", () => {
  const alert = (severity: string, zone: string, msgType = "Alert") => ({
    alert: {
      msgType,
      info: [
        {
          language: "es-ES",
          event: "Aviso de vientos",
          severity,
          onset: "2026-12-22T14:00:00+01:00",
          expires: "2026-12-22T23:59:59+01:00",
          area: [{ areaDesc: zone }],
        },
      ],
    },
  });

  it("merges the updates, drops the green ones and keeps to the area", async () => {
    const read = vi.fn(async (filter: (name: string) => boolean) => {
      expect(filter("Z_AFAZ645501CO.xml")).toBe(true);
      expect(filter("Z_AFAZ765501CO.xml")).toBe(false);
      return [
        alert("Severe", "Menorca"),
        alert("Severe", "Ibiza"),
        alert("Minor", "Mallorca"),
        alert("Extreme", "Cancelada", "Cancel"),
      ];
    });
    const archive = vi.fn(async () => [
      { filename: "a", read },
      { filename: "b", read },
    ]);
    const { text } = await call({ warnings: { archive } }, "get_warnings_history", {
      date: "2026-12-22",
      area: "Baleares",
    });
    expect(archive).toHaveBeenCalledWith("2026-12-22T00:00:00UTC", "2026-12-22T23:59:59UTC");
    expect(text).toContain("Illes Balears on 2026-12-22: 1");
    expect(text).toContain("[orange] Aviso de vientos");
    expect(text).toContain("Ibiza; Menorca");
    expect(text).not.toMatch(/Mallorca|Cancelada/);
  });
});

describe("get_solar_radiation", () => {
  it("converts the totals of the nearest station that measured", async () => {
    const client = {
      radiation: {
        daily: async () => ({
          date: "2026-12-24",
          stations: [
            { name: "Haro", idema: "9121X", series: {} },
            {
              name: "Logroño",
              idema: "9170",
              series: {
                global: {
                  unit: "10 kJ/m2",
                  total: 720,
                  readings: [
                    { hour: 5, value: 0 },
                    { hour: 12, value: 180 },
                  ],
                },
              },
            },
          ],
        }),
      },
      observation: {
        allStations: async () => [
          { idema: "9121X", lat: 42.57, lon: -2.85 },
          { idema: "9170", lat: 42.45, lon: -2.33 },
        ],
      },
    };
    const { text } = await call(client, "get_solar_radiation", { location: "Haro" });
    expect(text).toContain("Logroño (9170)");
    expect(text).toContain("Global: 2.00 kWh/m² (7.20 MJ/m²)");
    expect(text).toContain("12h 0.50 kWh/m²");
  });
});

describe("get_ozone_layer", () => {
  it("summarises the sondes and says when the stations are empty", async () => {
    const ozone = {
      totals: async () => ({ date: "2026-12-24", stations: [{ name: "Izaña", idema: "C430E" }] }),
      profile: async (station: string) => ({
        station,
        launchedAt: "2026-12-16T10:53:00Z",
        integratedOzone: 232.48,
        levels: [
          { ozonePartialPressure: 1.1, height: 640, pressure: 952 },
          { ozonePartialPressure: 15.4, height: 22600, pressure: 35 },
        ],
      }),
    };
    const { text } = await call({ ozone }, "get_ozone_layer");
    expect(text).toContain("no station values");
    expect(text).toContain("Integrated ozone: 232 DU");
    expect(text).toContain("15.4 mPa at 22.6 km");
  });
});

describe("get_municipality", () => {
  it("returns the register entry", async () => {
    const get = vi.fn(async () => [
      {
        nombre: "Lleida",
        altitud: "167",
        num_hab: "139176",
        latitud_dec: "41.6",
        longitud_dec: "0.6",
      },
    ]);
    const { text } = await call({ municipalities: { get } }, "get_municipality", {
      location: "Lleida",
    });
    expect(get).toHaveBeenCalledWith("25120");
    expect(text).toContain("Population: 139176");
  });
});

describe("get_nearest_observation", () => {
  it("returns the newest reading of the station, not the first one", async () => {
    const reading = { idema: "9170", ubi: "LOGROÑO", lat: 42.45, lon: -2.33, alt: 353 };
    const allStations = async () => [
      { ...reading, fint: "2026-12-25T11:00:00+0000", ta: 9.9 },
      { ...reading, fint: "2026-12-25T22:00:00+0000", ta: 8.3 },
    ];
    const { text } = await call({ observation: { allStations } }, "get_nearest_observation", {
      location: "Logroño",
    });
    expect(text).toContain("Last reading: 2026-12-25T22:00:00+0000");
    expect(text).toContain("8.3°C");
  });
});

describe("get_warnings", () => {
  const latest = async () => [
    {
      alert: {
        info: [{ language: "es-ES", event: "Verde", headline: "h", severity: "Minor", area: [] }],
      },
    },
  ];

  it("does not present green bulletins as active warnings", async () => {
    const { text } = await call({ warnings: { latest } }, "get_warnings", { area: "La Rioja" });
    expect(text).toBe("No active warnings for La Rioja right now.");
  });

  it("shows them on request", async () => {
    const { text } = await call({ warnings: { latest } }, "get_warnings", {
      area: "La Rioja",
      minSeverity: "Minor",
    });
    expect(text).toContain("Verde");
  });
});
