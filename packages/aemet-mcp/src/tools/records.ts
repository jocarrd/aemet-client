import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  AemetNotFoundError,
  EXTREME_PARAMETERS,
  type AemetClient,
  type PrecipitationExtremes,
  type TemperatureExtremes,
  type WindExtremes,
} from "aemet-client";
import { LOCATION_DESCRIPTION, locationToPoint, nearestClimateStations } from "../location.js";
import { ResolutionError } from "../resolve.js";
import { MONTH_NAMES, errorContent, resolutionErrorContent, textContent } from "./shared.js";

const MAX_STATIONS = 5;

const inputSchema = {
  location: z.string().min(1).describe(LOCATION_DESCRIPTION),
  variable: z
    .enum(["temperature", "precipitation", "wind"])
    .optional()
    .describe("Which records to return (default 'temperature')."),
};

export function registerRecordsTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_station_records",
    {
      title: "All-time records at the nearest AEMET station that has them",
      description:
        "Returns the all-time records of the AEMET climatological station nearest to the location, for each month and for the whole year, with the date they were set: highest and lowest temperature, wettest day and month, or strongest gust. Use it to tell whether a value is a record or how unusual it is. Stations without records are skipped, so check the distance.",
      inputSchema,
    },
    async ({ location, variable = "temperature" }) => {
      try {
        const target = locationToPoint(location);
        const candidates = await nearestClimateStations(client, target.point, MAX_STATIONS);
        for (const { item, distance } of candidates) {
          const lines = await readRecords(client, item.indicativo, variable);
          if (!lines) continue;
          return textContent(
            [
              `Records of ${item.nombre} (${item.indicativo}), ${distance.toFixed(1)} km from ${target.label}, altitude ${item.altitud} m`,
              ...lines.map((line) => `  ${line}`),
            ].join("\n"),
          );
        }
        return errorContent(
          `None of the ${candidates.length} stations nearest to ${target.label} has ${variable} records.`,
        );
      } catch (err) {
        if (err instanceof ResolutionError) return resolutionErrorContent(err);
        throw err;
      }
    },
  );
}

async function readRecords(
  client: AemetClient,
  idema: string,
  variable: "temperature" | "precipitation" | "wind",
): Promise<string[] | undefined> {
  try {
    return await readVariable(client, idema, variable);
  } catch (err) {
    if (err instanceof AemetNotFoundError) return undefined;
    throw err;
  }
}

async function readVariable(
  client: AemetClient,
  idema: string,
  variable: "temperature" | "precipitation" | "wind",
): Promise<string[] | undefined> {
  switch (variable) {
    case "temperature":
      return temperatureLines(
        await client.climatology.extremes(idema, EXTREME_PARAMETERS.temperature),
      );
    case "precipitation":
      return precipitationLines(
        await client.climatology.extremes(idema, EXTREME_PARAMETERS.precipitation),
      );
    case "wind":
      return windLines(await client.climatology.extremes(idema, EXTREME_PARAMETERS.wind));
  }
}

function temperatureLines(data: TemperatureExtremes): string[] | undefined {
  if (!data.temMax?.some(Boolean)) return undefined;
  return periods((i, month) => {
    const max = dated(
      tenths(data.temMax[i], "°C"),
      data.diaMax[i],
      month(data.mesMax),
      data.anioMax[i],
    );
    const min = dated(
      tenths(data.temMin[i], "°C"),
      data.diaMin[i],
      month(data.mesMin),
      data.anioMin[i],
    );
    return `highest ${max}; lowest ${min}`;
  });
}

function precipitationLines(data: PrecipitationExtremes): string[] | undefined {
  if (!data.precMaxDia?.some(Boolean)) return undefined;
  return periods((i, month) => {
    const day = dated(
      tenths(data.precMaxDia[i], " mm"),
      data.diaMaxDia[i],
      month(data.mesMaxDia),
      data.anioMaxDia[i],
    );
    const total = dated(
      tenths(data.precMaxMen[i], " mm"),
      undefined,
      month(data.mesMaxMen),
      data.anioMaxMen[i],
    );
    return `wettest day ${day}; wettest month ${total}`;
  });
}

function windLines(data: WindExtremes): string[] | undefined {
  if (!data.rachMax?.some(Boolean)) return undefined;
  return periods((i, month) => {
    const speed = data.rachMax[i] ? `${data.rachMax[i]} km/h` : undefined;
    return `strongest gust ${dated(speed, data.dia[i], month(data.mes), data.anio[i])}`;
  });
}

function periods(
  describe: (index: number, month: (annualMonth: string) => string) => string,
): string[] {
  return [...MONTH_NAMES, "Year"].map(
    (name, i) =>
      `${name}: ${describe(i, (annual) => MONTH_NAMES[i < 12 ? i : Number(annual) - 1] ?? "")}`,
  );
}

function tenths(value: string | undefined, unit: string): string | undefined {
  const parsed = Number(value);
  if (!value || !Number.isFinite(parsed)) return undefined;
  return `${(parsed / 10).toFixed(1)}${unit}`;
}

function dated(
  value: string | undefined,
  day: string | undefined,
  month: string,
  year: string | undefined,
): string {
  if (!value) return "n/a";
  return `${value} (${[day, month, year].filter(Boolean).join(" ")})`;
}
