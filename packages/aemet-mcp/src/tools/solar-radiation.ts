import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  findNearest,
  type AemetClient,
  type RadiationSeries,
  type RadiationStation,
  type RadiationType,
} from "aemet-client";
import { LOCATION_DESCRIPTION, locationToPoint } from "../location.js";
import { ResolutionError } from "../resolve.js";
import { errorContent, resolutionErrorContent, textContent } from "./shared.js";

const KWH_PER_TEN_KJ = 1 / 360;

const LABELS: Record<RadiationType, string> = {
  global: "Global",
  direct: "Direct",
  diffuse: "Diffuse",
  infrared: "Infrared",
  ultraviolet: "Erythemal ultraviolet",
};

const inputSchema = {
  location: z.string().min(1).describe(LOCATION_DESCRIPTION),
};

export function registerSolarRadiationTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_solar_radiation",
    {
      title: "Measured solar radiation at the nearest AEMET station",
      description:
        "Returns the solar radiation measured the day before at the AEMET radiometric station nearest to the location: daily totals of global, direct, diffuse, infrared and erythemal ultraviolet radiation, plus the hourly global values. Useful for photovoltaic and agronomic questions. The network is small, so the station can be far away; the distance is given.",
      inputSchema,
    },
    async ({ location }) => {
      try {
        const target = locationToPoint(location);
        const [report, observations] = [
          await client.radiation.daily(),
          await client.observation.allStations(),
        ];
        const coords = new Map(observations.map((s) => [s.idema, { lat: s.lat, lon: s.lon }]));
        const measuring = report.stations.filter((s) => Object.keys(s.series).length > 0);
        const nearest = findNearest(target.point, measuring, (s) => coords.get(s.idema));
        if (!nearest) return errorContent("AEMET returned no radiation measurements.");
        return textContent(
          formatStation(nearest.item, nearest.distance, target.label, report.date ?? "n/a"),
        );
      } catch (err) {
        if (err instanceof ResolutionError) return resolutionErrorContent(err);
        throw err;
      }
    },
  );
}

function formatStation(
  station: RadiationStation,
  distance: number,
  label: string,
  date: string,
): string {
  const lines = [
    `Radiation measured on ${date} at ${station.name} (${station.idema}), ${distance.toFixed(0)} km from ${label}`,
  ];
  for (const [type, name] of Object.entries(LABELS)) {
    const series = station.series[type as RadiationType];
    if (series?.total !== undefined) lines.push(`  ${name}: ${energy(series, series.total)}`);
  }
  const hourly = station.series.global?.readings.filter((r) => r.value > 0) ?? [];
  if (hourly.length > 0) {
    lines.push(
      `  Global by hour ending (true solar time): ${hourly
        .map((r) => `${r.hour}h ${(r.value * KWH_PER_TEN_KJ).toFixed(2)}`)
        .join(", ")} kWh/m²`,
    );
  }
  return lines.join("\n");
}

function energy(series: RadiationSeries, value: number): string {
  if (series.unit === "J/m2") return `${value} J/m²`;
  return `${(value * KWH_PER_TEN_KJ).toFixed(2)} kWh/m² (${(value / 100).toFixed(2)} MJ/m²)`;
}
