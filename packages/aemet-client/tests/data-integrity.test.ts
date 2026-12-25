import { describe, expect, it } from "vitest";
import { findMunicipalitiesByName, findMunicipalityByCode } from "../src/data/index.js";
import { AemetNotFoundError } from "../src/errors.js";
import { repairMojibake } from "../src/utils/archive.js";
import { toAemetDate } from "../src/utils/date.js";
import { clientServing, json } from "./helpers/aemet.js";

describe("repairMojibake", () => {
  it.each([
    "Agüimes",
    "Sigüenza",
    "Logroño",
    "Ávila",
    "Cabrera d'Anoia",
    "Móra la Nova",
    "Alcúdia",
  ])("restores %s from UTF-8 read as ISO-8859-15", (name) => {
    const broken = new TextDecoder("iso-8859-15").decode(new TextEncoder().encode(name));
    expect(repairMojibake(broken)).toBe(name);
  });
});

describe("dates", () => {
  it("rejects impossible days", () => {
    expect(() => toAemetDate("2026-13-45")).toThrow(/Invalid date/);
    expect(() => toAemetDate("2026-02-30")).toThrow(/Invalid date/);
  });

  it("covers the whole day when the archive starts and ends on it", async () => {
    const { client, paths } = clientServing({ body: new Uint8Array(1024) });
    await client.warnings.archive("2026-12-22", "2026-12-22");
    expect(paths[0]).toBe(
      "/avisos_cap/archivo/fechaini/2026-12-22T00:00:00UTC/fechafin/2026-12-22T23:59:59UTC",
    );
  });
});

describe("files", () => {
  it("throws the error AEMET serves in place of an image", async () => {
    const { client } = clientServing(json({ descripcion: "datos expirados", estado: 404 }));
    await expect(client.lightning.mapImage()).rejects.toBeInstanceOf(AemetNotFoundError);
  });
});

describe("municipalities", () => {
  it("keeps the ones missing from AEMET's register", () => {
    expect(findMunicipalityByCode("18077")?.name).toBe("Fornes");
    expect(findMunicipalityByCode("18106")?.name).toBe("Játar");
  });

  it("has Cotobade only once, merged with Cerdedo", () => {
    expect(findMunicipalityByCode("36012")).toBeUndefined();
    expect(findMunicipalityByCode("36902")).toBeDefined();
  });

  it("ignores the leading article", () => {
    expect(findMunicipalitiesByName("Coruña", 1)[0]?.ineCode).toBe("15030");
    expect(findMunicipalitiesByName("Rozas", 1)[0]?.ineCode).toBe("28127");
  });
});
