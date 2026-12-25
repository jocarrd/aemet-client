import { describe, expect, it } from "vitest";
import { CAP_AREAS } from "../../src/resources/warnings/index.js";
import { E2E_ENABLED, live } from "./_setup.js";

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!E2E_ENABLED)("routes added in 0.6.0 (live)", () => {
  it("reads the written forecast of a province", async (ctx) => {
    const forecast = await live(ctx, (c) => c.prediction.provincial("26", "hoy"));
    expect(forecast.title).toContain("LA RIOJA");
    expect(forecast.issuedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it("reads the UV index", async (ctx) => {
    const forecast = await live(ctx, (c) => c.prediction.uvIndex(0));
    expect(forecast.CIUDAD.length).toBeGreaterThan(40);
  });

  it("reads the avalanche bulletin", async (ctx) => {
    const bulletin = await live(ctx, (c) => c.mountain.avalanche("1"));
    expect(bulletin.title).toMatch(/nivológica/i);
  });

  it("downloads the lightning map as an image", async (ctx) => {
    const image = await live(ctx, (c) => c.lightning.mapImage());
    expect(image.contentType).toMatch(/^image\//);
  });

  it("downloads the fire risk map as an image", async (ctx) => {
    const image = await live(ctx, (c) => c.fires.estimatedRiskImage("p"));
    expect(image.contentType).toMatch(/^image\//);
  });

  it("reads the municipality register", async (ctx) => {
    const [record] = await live(ctx, (c) => c.municipalities.get("26089"));
    expect(record?.nombre).toBe("Logroño");
  });

  it("reads the radiation report", async (ctx) => {
    const report = await live(ctx, (c) => c.radiation.daily());
    expect(report.stations.length).toBeGreaterThan(10);
  });

  it("reads the station extremes", async (ctx) => {
    const extremes = await live(ctx, (c) => c.climatology.extremes("9170", "T"));
    expect(extremes.temMax).toHaveLength(13);
  });

  it("reads one day of every climate station", async (ctx) => {
    const records = await live(ctx, (c) =>
      c.climatology.dailyAllStations(daysAgo(10), daysAgo(10)),
    );
    expect(records.length).toBeGreaterThan(300);
  });

  it("keeps the region codes in step with the zones AEMET sends", async (ctx) => {
    const documents = await live(ctx, (c) => c.warnings.latest(CAP_AREAS.laRioja));
    const zones = documents.flatMap((d) => d.alert.info.flatMap((i) => i.area));
    expect(zones.map((z) => z.areaDesc).join()).toMatch(/rioja/i);
  });
});
