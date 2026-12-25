import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  FIRE_RISK_AREAS,
  REGIONAL_RADARS,
  SATELLITE_PRODUCTS,
  type AemetClient,
  type DownloadedFile,
  type FireRiskDay,
} from "aemet-client";
import { ResolutionError, normalize } from "../resolve.js";
import { errorContent, resolutionErrorContent, type ToolResult } from "./shared.js";

const inputSchema = {
  product: z
    .enum(["radar", "lightning", "fire_risk", "surface_analysis", "sea_temperature", "vegetation"])
    .describe(
      "'radar' (one regional radar, needs `area`), 'lightning' (recent strikes over Spain), 'fire_risk' (forest fire danger), 'surface_analysis' (isobars and fronts), 'sea_temperature' or 'vegetation' (satellite).",
    ),
  area: z
    .string()
    .optional()
    .describe(
      `Radar: one of ${Object.keys(REGIONAL_RADARS).join(", ")}. Fire risk: 'peninsula' (default, includes the Balearic Islands) or 'canarias'. Ignored by the other products.`,
    ),
  day: z
    .number()
    .int()
    .min(0)
    .max(7)
    .optional()
    .describe("Fire risk only: 0 for the current estimate (default), 1-7 for days ahead."),
};

interface MapRequest {
  title: string;
  load: () => Promise<DownloadedFile>;
}

export function registerWeatherMapTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_weather_map",
    {
      title: "AEMET map as an image: radar, lightning, fire risk, isobars, satellite",
      description:
        "Returns an official AEMET map as an image: rain radar for a region, lightning strikes, forest fire risk, the surface pressure analysis, sea surface temperature or the vegetation index. The times and the legend are printed on the image itself.",
      inputSchema,
    },
    async ({ product, area, day = 0 }): Promise<ToolResult> => {
      try {
        const { title, load } = mapRequest(client, product, area, day);
        const image = await load();
        if (!image.contentType.startsWith("image/")) {
          return errorContent("AEMET did not return an image for this map. Try again later.");
        }
        return {
          content: [
            { type: "text", text: `${title} — source: AEMET` },
            {
              type: "image",
              data: Buffer.from(image.bytes).toString("base64"),
              mimeType: image.contentType,
            },
          ],
        };
      } catch (err) {
        if (err instanceof ResolutionError) return resolutionErrorContent(err);
        throw err;
      }
    },
  );
}

function mapRequest(
  client: AemetClient,
  product: z.infer<typeof inputSchema.product>,
  area: string | undefined,
  day: number,
): MapRequest {
  switch (product) {
    case "radar": {
      const [name, code] = resolveRadar(area);
      return { title: `Radar ${name}`, load: () => client.radar.regionalImage(code) };
    }
    case "lightning":
      return { title: "Lightning strikes", load: () => client.lightning.mapImage() };
    case "surface_analysis":
      return { title: "Surface pressure analysis", load: () => client.maps.analysisImage() };
    case "sea_temperature":
      return {
        title: "Sea surface temperature",
        load: () => client.satellite.productImage(SATELLITE_PRODUCTS.sst),
      };
    case "vegetation":
      return {
        title: "Vegetation index",
        load: () => client.satellite.productImage(SATELLITE_PRODUCTS.nvdi),
      };
    case "fire_risk": {
      const zone = resolveFireArea(area);
      return day === 0
        ? {
            title: "Forest fire risk, current estimate",
            load: () => client.fires.estimatedRiskImage(zone),
          }
        : {
            title: `Forest fire risk, ${day} day${day === 1 ? "" : "s"} ahead`,
            load: () => client.fires.forecastRiskImage(day as FireRiskDay, zone),
          };
    }
  }
}

function resolveRadar(area: string | undefined): [string, string] {
  const query = normalize(area ?? "");
  const entry = Object.entries(REGIONAL_RADARS).find(
    ([name, code]) => normalize(name) === query || code === query,
  );
  if (!entry) {
    throw new ResolutionError(
      area ? `AEMET has no regional radar called "${area}"` : "The radar needs an area",
      `Known radars: ${Object.keys(REGIONAL_RADARS).join(", ")}.`,
    );
  }
  return entry;
}

function resolveFireArea(area: string | undefined) {
  const query = normalize(area ?? "peninsula");
  if (/^(p|peninsula|espana|baleares)$/.test(query)) return FIRE_RISK_AREAS.peninsula;
  if (/^(c|canarias|islascanarias)$/.test(query)) return FIRE_RISK_AREAS.canarias;
  throw new ResolutionError(
    `AEMET has no fire risk map for "${area}"`,
    "Use 'peninsula' or 'canarias'.",
  );
}
