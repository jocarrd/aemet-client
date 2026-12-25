import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AemetClient, type AemetClientConfig, MemoryCacheAdapter } from "aemet-client";
import { registerForecastTool } from "./tools/forecast.js";
import { registerWarningsTool } from "./tools/warnings.js";
import { registerObservationTool } from "./tools/observation.js";
import { registerClimatologyTool } from "./tools/climatology.js";
import { registerBeachTool } from "./tools/beach.js";
import { registerMountainTool } from "./tools/mountain.js";
import { registerMaritimeTool } from "./tools/maritime.js";
import { registerAirQualityTool } from "./tools/air-quality.js";
import { registerTextForecastTool } from "./tools/text-forecast.js";
import { registerAvalancheTool } from "./tools/avalanche.js";
import { registerUvTool } from "./tools/uv.js";
import { registerWeatherMapTool } from "./tools/weather-map.js";
import { registerRecordsTool } from "./tools/records.js";
import { registerDailyExtremesTool } from "./tools/daily-extremes.js";
import { registerWarningsHistoryTool } from "./tools/warnings-history.js";
import { registerSolarRadiationTool } from "./tools/solar-radiation.js";
import { registerOzoneTool } from "./tools/ozone.js";
import { registerMunicipalityTool } from "./tools/municipality.js";

export const SERVER_NAME = "aemet-mcp";
export const SERVER_VERSION = "0.4.0";

export interface CreateServerOptions {
  apiKey?: string;
  client?: AemetClient;
  clientConfig?: Omit<AemetClientConfig, "apiKey">;
  cacheTtlSeconds?: number;
}

export function createServer(options: CreateServerOptions = {}): {
  server: McpServer;
  client: AemetClient;
} {
  const client = options.client ?? lazyClient(options);

  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { capabilities: { tools: {} } },
  );

  registerForecastTool(server, client);
  registerWarningsTool(server, client);
  registerObservationTool(server, client);
  registerClimatologyTool(server, client);
  registerBeachTool(server, client);
  registerMountainTool(server, client);
  registerMaritimeTool(server, client);
  registerAirQualityTool(server, client);
  registerTextForecastTool(server, client);
  registerAvalancheTool(server, client);
  registerUvTool(server, client);
  registerWeatherMapTool(server, client);
  registerRecordsTool(server, client);
  registerDailyExtremesTool(server, client);
  registerWarningsHistoryTool(server, client);
  registerSolarRadiationTool(server, client);
  registerOzoneTool(server, client);
  registerMunicipalityTool(server, client);

  return { server, client };
}

export const DEFAULT_CACHE_TTL_SECONDS = 600;

/**
 * The client is built on first use, not when the server starts. Without this,
 * a missing AEMET_API_KEY killed the process before the handshake: MCP clients
 * showed the server as broken instead of listing its tools, and registries that
 * introspect servers (Glama, Docker MCP) could not enumerate them at all. Now
 * `tools/list` works with no key, and the same clear error surfaces on the
 * first tool call.
 */
function lazyClient(options: CreateServerOptions): AemetClient {
  let real: AemetClient | undefined;
  return new Proxy({} as AemetClient, {
    get(_target, prop) {
      real ??= buildClient(options);
      const value: unknown = Reflect.get(real, prop, real);
      return typeof value === "function" ? value.bind(real) : value;
    },
  });
}
const MAX_CACHE_ENTRIES = 500;

function buildClient(options: CreateServerOptions): AemetClient {
  const apiKey = options.apiKey ?? process.env.AEMET_API_KEY;
  if (!apiKey) {
    throw new Error(
      "AEMET_API_KEY is required. Set it in the MCP client's `env` block or pass apiKey to createServer().",
    );
  }
  const clientConfig = options.clientConfig ?? {};
  const ttl = options.cacheTtlSeconds ?? cacheTtlFromEnv();
  return new AemetClient({
    apiKey,
    userAgent: `${SERVER_NAME}/${SERVER_VERSION}`,
    ...(ttl > 0 && clientConfig.cache === undefined
      ? { cache: { adapter: new MemoryCacheAdapter({ maxEntries: MAX_CACHE_ENTRIES }), ttl } }
      : {}),
    ...clientConfig,
  });
}

function cacheTtlFromEnv(): number {
  const raw = process.env.AEMET_CACHE_TTL;
  if (raw === undefined || raw.trim() === "") return DEFAULT_CACHE_TTL_SECONDS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_CACHE_TTL_SECONDS;
  return parsed;
}
