import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { AemetClient } from "../src/client.js";
import { run } from "../src/cli.js";
import type { FetchLike } from "../src/transport.js";

function captureOutput() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    stdout: { write: (c: string | Uint8Array) => out.push(String(c)) },
    stderr: { write: (c: string | Uint8Array) => err.push(String(c)) },
    out: () => out.join(""),
    err: () => err.join(""),
  };
}

function fixtureClient(responses: Array<{ status: number; body: unknown }>) {
  let i = 0;
  const fetch: FetchLike = async () => {
    const r = responses[i++];
    if (!r) throw new Error("unexpected fetch");
    return new Response(JSON.stringify(r.body), {
      status: r.status,
      headers: { "content-type": "application/json" },
    });
  };
  return new AemetClient({ apiKey: "k", fetch, retryBaseDelayMs: 1 });
}

describe("CLI", () => {
  it("prints help with --help", async () => {
    const cap = captureOutput();
    const code = await run(["--help"], { stdout: cap.stdout, stderr: cap.stderr });
    expect(code).toBe(0);
    expect(cap.out()).toContain("aemet-client");
    expect(cap.out()).toContain("Forecasts:");
  });

  it("prints help when no command is given", async () => {
    const cap = captureOutput();
    const code = await run([], { stdout: cap.stdout, stderr: cap.stderr });
    expect(code).toBe(0);
    expect(cap.out()).toContain("Usage:");
  });

  it("rejects unknown commands with exit 2", async () => {
    const cap = captureOutput();
    const code = await run(["bogus"], {
      stdout: cap.stdout,
      stderr: cap.stderr,
      createClient: () => fixtureClient([]),
    });
    expect(code).toBe(2);
    expect(cap.err()).toContain("Unknown command");
  });

  it("forecast prints a summary", async () => {
    const cap = captureOutput();
    const client = fixtureClient([
      { status: 200, body: { descripcion: "exito", estado: 200, datos: "https://x/d" } },
      {
        status: 200,
        body: [
          {
            origen: {
              productor: "AEMET",
              web: "",
              enlace: "",
              language: "es",
              copyright: "",
              notaLegal: "",
            },
            elaborado: "2026-05-17",
            nombre: "Madrid",
            provincia: "Madrid",
            id: "28079",
            version: "1.0",
            prediccion: {
              dia: [
                {
                  fecha: "2026-05-17",
                  probPrecipitacion: [],
                  cotaNieveProv: [],
                  estadoCielo: [],
                  viento: [],
                  rachaMax: [],
                  temperatura: { maxima: 28, minima: 14, dato: [] },
                  sensTermica: { maxima: 27, minima: 13, dato: [] },
                  humedadRelativa: { maxima: 80, minima: 30, dato: [] },
                },
              ],
            },
          },
        ],
      },
    ]);
    const code = await run(["forecast", "28079"], {
      stdout: cap.stdout,
      stderr: cap.stderr,
      createClient: () => client,
    });
    expect(code).toBe(0);
    expect(cap.out()).toContain("Madrid");
    expect(cap.out()).toMatch(/Sun 17 May .*14° +28°/);
  });

  it("forecast --json prints raw JSON", async () => {
    const cap = captureOutput();
    const client = fixtureClient([
      { status: 200, body: { descripcion: "exito", estado: 200, datos: "https://x/d" } },
      { status: 200, body: [{ id: "28079" }] },
    ]);
    const code = await run(["forecast", "28079", "--json"], {
      stdout: cap.stdout,
      stderr: cap.stderr,
      createClient: () => client,
    });
    expect(code).toBe(0);
    expect(JSON.parse(cap.out())).toEqual([{ id: "28079" }]);
  });

  it("climate requires --from and --to", async () => {
    const cap = captureOutput();
    const client = fixtureClient([]);
    const code = await run(["climate", "3195"], {
      stdout: cap.stdout,
      stderr: cap.stderr,
      createClient: () => client,
    });
    expect(code).toBe(1);
    expect(cap.err()).toContain("--from and --to are required");
  });

  it("radar prints the resolved URL", async () => {
    const cap = captureOutput();
    const client = fixtureClient([
      {
        status: 200,
        body: {
          descripcion: "exito",
          estado: 200,
          datos: "https://opendata.aemet.es/sh/img-va.gif",
        },
      },
    ]);
    const code = await run(["radar", "va"], {
      stdout: cap.stdout,
      stderr: cap.stderr,
      createClient: () => client,
    });
    expect(code).toBe(0);
    expect(cap.out().trim()).toBe("https://opendata.aemet.es/sh/img-va.gif");
  });

  it("surfaces AemetError with exit code 1", async () => {
    const cap = captureOutput();
    const client = fixtureClient([
      { status: 401, body: { descripcion: "JWT strings must contain 2 periods", estado: 401 } },
    ]);
    const code = await run(["forecast", "28079"], {
      stdout: cap.stdout,
      stderr: cap.stderr,
      createClient: () => client,
    });
    expect(code).toBe(1);
    expect(cap.err()).toContain("AemetAuthError");
    expect(cap.err()).toContain("status: 401");
  });

  async function runWith(
    argv: string[],
    respond: (path: string) => unknown,
  ): Promise<{ code: number; out: string; err: string; paths: string[] }> {
    const cap = captureOutput();
    const paths: string[] = [];
    const fetch: FetchLike = async (url) => {
      const { hostname, pathname } = new URL(url);
      const path = decodeURI(pathname.replace("/opendata/api", ""));
      if (hostname === "aemet.test") {
        const body = respond(path);
        return typeof body === "string" ? new Response(body) : Response.json(body);
      }
      paths.push(path);
      return Response.json({
        descripcion: "exito",
        estado: 200,
        datos: `https://aemet.test${path}`,
      });
    };
    const code = await run(argv, {
      stdout: cap.stdout,
      stderr: cap.stderr,
      createClient: () => new AemetClient({ apiKey: "k", fetch, retryBaseDelayMs: 1 }),
    });
    return { code, out: cap.out(), err: cap.err(), paths };
  }

  it("resolves the municipality by name", async () => {
    const { code, paths } = await runWith(["forecast", "a", "coruña", "--json"], () => []);
    expect(code).toBe(0);
    expect(paths).toEqual(["/prediccion/especifica/municipio/diaria/15030"]);
  });

  it("lists the candidates of an ambiguous name", async () => {
    const { code, err, paths } = await runWith(["forecast", "Villanueva"], () => []);
    expect(code).toBe(1);
    expect(err).toContain("28176  Villanueva de la Cañada (Madrid)");
    expect(paths).toEqual([]);
  });

  it("text picks the province and warns about an old bulletin", async () => {
    const { code, out, paths } = await runWith(
      ["text", "La", "Rioja", "--period", "tomorrow"],
      () => "PREDICCIÓN\nDÍA 5 DE MAYO DE 2020 A LAS 07:05 HORA OFICIAL\nPoco nuboso.",
    );
    expect(code).toBe(0);
    expect(paths).toEqual(["/prediccion/provincia/manana/26"]);
    expect(out).toMatch(/^Note: AEMET issued this text \d+ days ago/);
    expect(out).toContain("Poco nuboso.");
  });

  it("text explains which periods a province has", async () => {
    const { code, err } = await runWith(["text", "Soria", "--period", "medium"], () => "");
    expect(code).toBe(1);
    expect(err).toContain("--period today, tomorrow");
  });

  it("station finds the nearest one and shows the newest reading first", async () => {
    const reading = { idema: "9170", ubi: "LOGROÑO", lat: 42.45, lon: -2.33, alt: 353 };
    const { out, paths } = await runWith(["station", "Logroño"], () => [
      { ...reading, fint: "2026-12-25T11:00:00+0000", ta: 9.9 },
      { ...reading, fint: "2026-12-25T22:00:00+0000", ta: 8.3 },
    ]);
    expect(paths).toEqual([
      "/observacion/convencional/todas",
      "/observacion/convencional/datos/estacion/9170",
    ]);
    expect(out).toContain("LOGROÑO (9170)");
    expect(out.indexOf("22:00")).toBeLessThan(out.indexOf("11:00"));
  });

  it("uv filters by city", async () => {
    const { out } = await runWith(["uv", "logroño"], () => ({
      FECHA_VALIDEZ: "2026-12-25T12:00:00",
      CIUDAD: [
        { id: "26089", valor: "Logroño", uv: "1", canarias: "0" },
        { id: "28079", valor: "Madrid", uv: "2", canarias: "0" },
      ],
    }));
    expect(out).toContain("Logroño  1");
    expect(out).not.toContain("Madrid");
  });

  it("map asks for the fire risk of the requested day", async () => {
    const { out, paths } = await runWith(["map", "fire", "canarias", "--day", "3"], () => "");
    expect(paths).toEqual(["/incendios/mapasriesgo/previsto/dia/3/area/c"]);
    expect(out.trim()).toMatch(/^https:/);
  });

  it("rejects an unknown municipality code instead of picking any station", async () => {
    const { code, err, paths } = await runWith(["station", "99999"], () => []);
    expect(code).toBe(1);
    expect(err).toContain("No municipality has the code 99999");
    expect(paths).toEqual([]);
  });

  it.each([
    [["text", "Comunidad Valenciana"], "/prediccion/ccaa/hoy/val"],
    [["text", "Valencia"], "/prediccion/provincia/hoy/46"],
    [["text", "La Rioja"], "/prediccion/provincia/hoy/26"],
    [["text", "La Rioja", "--period", "medium"], "/prediccion/ccaa/medioplazo/rio"],
    [["text", "España"], "/prediccion/nacional/hoy"],
  ])("%j reads %s", async (argv, path) => {
    const { code, paths } = await runWith(argv, () => "T\r\nTexto");
    expect(code).toBe(0);
    expect(paths).toEqual([path]);
  });

  it("ignores the climate stations with broken coordinates", async () => {
    const station = { provincia: "LA RIOJA", altitud: "353", indsinop: "" };
    const { code, out } = await runWith(
      ["climate", "Logroño", "--from", "2026-12-01", "--to", "2026-12-02"],
      (path) =>
        path.includes("inventario")
          ? [
              { ...station, indicativo: "0000X", nombre: "ROTA", latitud: "", longitud: "" },
              {
                ...station,
                indicativo: "9170",
                nombre: "LOGROÑO",
                latitud: "422708N",
                longitud: "021952W",
              },
            ]
          : [{ fecha: "2026-12-01", tmin: "1,0" }],
    );
    expect(code).toBe(0);
    expect(out).toContain("LOGROÑO (9170)");
  });

  it("prints the version of the package", async () => {
    const { code, out } = await runWith(["--version"], () => []);
    const manifest = new URL("../package.json", import.meta.url);
    expect(code).toBe(0);
    expect(out.trim()).toBe(JSON.parse(readFileSync(manifest, "utf8")).version);
  });

  it("beach accepts a name and its municipality", async () => {
    const { paths } = await runWith(["beach", "La Concha, Suances"], () => []);
    expect(paths).toEqual(["/prediccion/especifica/playa/3908503"]);
  });

  it("beach passes on a code that is not in the list yet", async () => {
    const { paths } = await runWith(["beach", "3908599"], () => []);
    expect(paths).toEqual(["/prediccion/especifica/playa/3908599"]);
  });

  it("beach lists the candidates of a repeated name", async () => {
    const { code, err, paths } = await runWith(["beach", "La Concha"], () => []);
    expect(code).toBe(1);
    expect(err).toContain("3908503  La Concha (Suances)");
    expect(paths).toEqual([]);
  });

  it("validates numeric flags", async () => {
    const { code, err } = await runWith(["forecast", "Madrid", "--days", "9"], () => []);
    expect(code).toBe(1);
    expect(err).toContain("--days");
  });
});

describe("CLI entry point", () => {
  it("runs when called through a symlink, as npx does", () => {
    const directory = mkdtempSync(join(tmpdir(), "aemet-cli-"));
    try {
      const link = join(directory, "aemet-client");
      symlinkSync(fileURLToPath(new URL("../dist/cli.js", import.meta.url)), link);
      expect(execFileSync(process.execPath, [link, "--help"], { encoding: "utf8" })).toContain(
        "aemet-client forecast Logroño",
      );
    } finally {
      rmSync(directory, { recursive: true });
    }
  });
});
