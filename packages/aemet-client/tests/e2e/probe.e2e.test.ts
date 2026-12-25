import { it } from "vitest";

const BASE = "https://opendata.aemet.es/opendata/api";
const KEY = process.env.AEMET_API_KEY ?? "";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const day = (offset: number) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

const PATHS = [
  "/prediccion/nacional/hoy",
  "/prediccion/nacional/manana",
  "/prediccion/nacional/pasadomanana",
  "/prediccion/nacional/medioplazo",
  "/prediccion/nacional/tendencia",
  `/prediccion/nacional/hoy/elaboracion/${day(-3)}`,
  `/prediccion/nacional/tendencia/elaboracion/${day(-3)}`,
  "/prediccion/ccaa/hoy/rio",
  "/prediccion/ccaa/manana/rio",
  "/prediccion/ccaa/pasadomanana/rio",
  "/prediccion/ccaa/medioplazo/rio",
  `/prediccion/ccaa/hoy/rio/elaboracion/${day(-3)}`,
  "/prediccion/provincia/hoy/26",
  "/prediccion/provincia/manana/353",
  `/prediccion/provincia/hoy/26/elaboracion/${day(-3)}`,
  "/prediccion/especifica/nivologica/0",
  "/prediccion/especifica/nivologica/1",
  "/prediccion/especifica/uvi/0",
  "/prediccion/especifica/municipio/diaria/todos",
  "/prediccion/especifica/municipio/horaria/todos",
  "/incendios/mapasriesgo/estimado/area/p",
  "/incendios/mapasriesgo/previsto/dia/1/area/p",
  "/maestro/municipio/id26089",
  "/maestro/municipio/26089",
  "/maestro/municipios",
  "/observacion/convencional/mensajes/tipomensaje/synop",
  "/observacion/convencional/mensajes/tipomensaje/temp",
  "/observacion/convencional/mensajes/tipomensaje/climat",
  "/productos/climatologicos/balancehidrico/2026/33",
  "/productos/climatologicos/capasshape/completas",
  "/productos/climatologicos/resumenclimatologico/nacional/2026/10",
  "/red/especial/ozono",
  "/red/especial/perfilozono/estacion/peninsula",
  "/red/especial/radiacion",
  "/red/rayos/mapa",
  `/avisos_cap/archivo/fechaini/${day(-3)}T00:00:00UTC/fechafin/${day(-2)}T00:00:00UTC`,
  `/valores/climatologicos/diarios/datos/fechaini/${day(-12)}T00:00:00UTC/fechafin/${day(-11)}T00:00:00UTC/todasestaciones`,
  "/valores/climatologicos/inventarioestaciones/estaciones/9170,3195",
  "/valores/climatologicos/valoresextremos/parametro/T/estacion/9170",
  "/valores/climatologicos/valoresextremos/parametro/P/estacion/9170",
  "/valores/climatologicos/valoresextremos/parametro/V/estacion/9170",
];

async function get(url: string): Promise<{ log: string; response?: Response }> {
  const seen: string[] = [];
  const start = Date.now();
  for (let i = 0; i < 6; i++) {
    try {
      const response = await fetch(url, {
        headers: { api_key: KEY, accept: "application/json" },
        signal: AbortSignal.timeout(40_000),
      });
      seen.push(`${response.status}@${Date.now() - start}ms`);
      if (![401, 403, 429, 500, 502, 503].includes(response.status)) {
        return { log: seen.join(" "), response };
      }
      if (i === 0) seen.push(`<${(await response.text()).slice(0, 160)}>`);
    } catch (error) {
      seen.push(`${(error as Error).name}@${Date.now() - start}ms`);
    }
    await wait(700 * 2 ** i);
  }
  return { log: seen.join(" ") };
}

function preview(bytes: Uint8Array, type: string): string {
  const charset = /charset=([^;]+)/i.exec(type)?.[1] ?? "utf-8";
  const head = bytes.slice(0, 4);
  const binary = [...head].some((b) => b === 0 || b > 0x7e);
  if (binary || /image|pdf|zip|tar|octet/.test(type)) {
    return `BIN ${[...bytes.slice(0, 48)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  }
  return new TextDecoder(charset).decode(bytes.slice(0, 1800));
}

it("probe", { timeout: 900_000 }, async () => {
  for (const path of PATHS) {
    const { log, response } = await get(BASE + path);
    console.log(`\n@@@ ${path}\nENVELOPE ${log}`);
    if (response) {
      const type = response.headers.get("content-type") ?? "";
      const text = new TextDecoder("iso-8859-15").decode(await response.arrayBuffer());
      let env: { datos?: string; metadatos?: string; estado?: number; descripcion?: string } = {};
      try {
        env = JSON.parse(text);
      } catch {
        console.log(`NOJSON ${type} ${text.slice(0, 200)}`);
      }
      console.log(`estado=${env.estado} desc=${env.descripcion} meta=${Boolean(env.metadatos)}`);
      if (env.datos) {
        const data = await get(env.datos);
        console.log(`DATOS ${data.log}`);
        if (data.response) {
          const dtype = data.response.headers.get("content-type") ?? "";
          const bytes = new Uint8Array(await data.response.arrayBuffer());
          console.log(`type=${dtype} bytes=${bytes.length}\n${preview(bytes, dtype)}`);
        }
      }
    }
    await wait(1500);
  }
});
