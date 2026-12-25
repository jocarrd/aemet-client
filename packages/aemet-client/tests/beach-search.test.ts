import { describe, expect, it } from "vitest";
import { BEACHES, findBeaches, findBeachesByPlace } from "../src/data/index.js";

const codes = (query: string, place?: string) => findBeaches(query, place).map((b) => b.id);

describe("findBeaches", () => {
  it("finds a beach by code and by name, whatever the accents", () => {
    expect(codes("3908503")).toEqual(["3908503"]);
    expect(codes("playa de el postiguet")).toEqual(["0301408"]);
  });

  it("narrows a repeated name by municipality", () => {
    expect(codes("La Concha").length).toBeGreaterThan(1);
    expect(codes("La Concha, Suances")).toEqual(["3908503"]);
    expect(codes("La Concha", "Suances")).toEqual(["3908503"]);
  });

  it("lists the beaches of a municipality", () => {
    expect(codes("Suances")).toEqual(findBeachesByPlace("Suances").map((b) => b.id));
  });

  it("returns nothing for unknown or empty input", () => {
    expect(codes("0000000")).toEqual([]);
    expect(codes("Atlantis")).toEqual([]);
    expect(codes("  ")).toEqual([]);
    expect(codes("!!!")).toEqual([]);
    expect(codes("La Concha, Soria")).toEqual([]);
  });

  it("has unique codes", () => {
    expect(new Set(BEACHES.map((b) => b.id)).size).toBe(BEACHES.length);
  });
});
