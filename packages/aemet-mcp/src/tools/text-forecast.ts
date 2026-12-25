import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  TEXT_FORECAST_PERIODS,
  type AemetClient,
  type NationalForecastPeriod,
  type ProvincialForecastPeriod,
  type RegionalForecastPeriod,
  type TextForecast,
} from "aemet-client";
import { resolveForecastArea } from "../data/forecast-areas.js";
import { ResolutionError } from "../resolve.js";
import { errorContent, resolutionErrorContent, staleNotice, textContent } from "./shared.js";

const PERIODS = {
  today: TEXT_FORECAST_PERIODS.today,
  tomorrow: TEXT_FORECAST_PERIODS.tomorrow,
  day_after_tomorrow: TEXT_FORECAST_PERIODS.dayAfterTomorrow,
  medium_range: TEXT_FORECAST_PERIODS.mediumRange,
} as const;

const SPAIN_RE = /^(esp|espa[nñ]a|spain)$/i;

const inputSchema = {
  place: z
    .string()
    .optional()
    .describe(
      "Province, island, autonomous community or municipality ('La Rioja', 'Tenerife', 'Andalucía', 'Haro'). Omit it for the whole of Spain.",
    ),
  period: z
    .enum(["today", "tomorrow", "day_after_tomorrow", "medium_range"])
    .optional()
    .describe(
      "Which bulletin to read (default 'today'). Provinces and islands only have 'today' and 'tomorrow'; the other two exist for Spain and for autonomous communities.",
    ),
};

export function registerTextForecastTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_text_forecast",
    {
      title: "Forecast written by AEMET's forecasters",
      description:
        "Returns the forecast text AEMET's forecasters write in Spanish for Spain, an autonomous community, a province or an island: significant phenomena, sky, precipitation, temperatures and wind. Use it for the general picture of an area or to explain why the weather is changing. For the numbers of a single town, use get_forecast. AEMET does not refresh every bulletin daily, so check the issue date in the answer.",
      inputSchema,
    },
    async ({ place, period = "today" }) => {
      try {
        const bulletin = await readBulletin(client, place?.trim(), PERIODS[period]);
        if (!bulletin.text) return errorContent("AEMET returned an empty forecast text.");
        return textContent(`${staleNotice(bulletin.issuedAt)}${bulletin.text}`);
      } catch (err) {
        if (err instanceof ResolutionError) return resolutionErrorContent(err);
        throw err;
      }
    },
  );
}

async function readBulletin(
  client: AemetClient,
  place: string | undefined,
  period: NationalForecastPeriod,
): Promise<TextForecast> {
  if (!place || SPAIN_RE.test(place)) return client.prediction.national(period);
  const provincial = period === "hoy" || period === "manana";
  const area = resolveForecastArea(place, provincial ? "province" : "region");
  return area.scope === "province"
    ? client.prediction.provincial(area.code, period as ProvincialForecastPeriod)
    : client.prediction.regional(area.code, period as RegionalForecastPeriod);
}
