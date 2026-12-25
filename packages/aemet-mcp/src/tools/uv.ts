import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { findNearest, type AemetClient, type UvDay } from "aemet-client";
import { findMunicipalityByCode } from "aemet-client/data";
import { LOCATION_DESCRIPTION, locationToPoint } from "../location.js";
import { ResolutionError } from "../resolve.js";
import { errorContent, resolutionErrorContent, textContent } from "./shared.js";

const inputSchema = {
  location: z.string().min(1).describe(LOCATION_DESCRIPTION),
  day: z.number().int().min(0).max(4).optional().describe("Days ahead, 0 (today, default) to 4."),
};

const CATEGORIES: ReadonlyArray<[number, string]> = [
  [11, "extreme"],
  [8, "very high"],
  [6, "high"],
  [3, "moderate"],
  [0, "low"],
];

export function registerUvTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_uv_index",
    {
      title: "Maximum UV index forecast",
      description:
        "Returns AEMET's forecast of the maximum UV index under clear skies, for the city nearest to the location among the 59 AEMET covers. Clouds lower the real value and altitude or snow raise it.",
      inputSchema,
    },
    async ({ location, day = 0 }) => {
      try {
        const target = locationToPoint(location);
        const forecast = await client.prediction.uvIndex(day as UvDay);
        const nearest = findNearest(target.point, forecast.CIUDAD, (city) =>
          findMunicipalityByCode(city.id),
        );
        if (!nearest) return errorContent("AEMET returned no UV index forecast.");
        const { valor, uv } = nearest.item;
        return textContent(
          [
            `UV index for ${forecast.FECHA_VALIDEZ.slice(0, 10)} near ${target.label}`,
            `  Maximum, clear sky: ${uv} (${categoryOf(Number(uv))})`,
            `  Reference city: ${valor}, ${nearest.distance.toFixed(0)} km away`,
            `  Issued: ${forecast.FECHA_ELABORACION}`,
          ].join("\n"),
        );
      } catch (err) {
        if (err instanceof ResolutionError) return resolutionErrorContent(err);
        throw err;
      }
    },
  );
}

function categoryOf(uv: number): string {
  return CATEGORIES.find(([min]) => uv >= min)?.[1] ?? "n/a";
}
