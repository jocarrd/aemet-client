import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AemetNotFoundError, type AemetClient, type CapInfo } from "aemet-client";
import { ResolutionError, capAreaName, resolveCapArea } from "../resolve.js";
import { errorContent, resolutionErrorContent, textContent } from "./shared.js";

const LEVELS = ["Moderate", "Severe", "Extreme"] as const;
const COLOURS: Record<(typeof LEVELS)[number], string> = {
  Moderate: "yellow",
  Severe: "orange",
  Extreme: "red",
};
const MAX_ROWS = 60;

const inputSchema = {
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .describe(
      "Day the warnings were issued, in UTC, as YYYY-MM-DD. The archive starts on 2018-06-18.",
    ),
  area: z
    .string()
    .min(1)
    .describe("Autonomous community ('Cataluña', 'La Rioja') or 'esp' for the whole of Spain."),
  minSeverity: z
    .enum(LEVELS)
    .optional()
    .describe(
      "Lowest level to include: 'Moderate' (yellow, default), 'Severe' (orange) or 'Extreme' (red).",
    ),
};

interface Row {
  info: CapInfo;
  zones: Set<string>;
}

export function registerWarningsHistoryTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_warnings_history",
    {
      title: "Weather warnings AEMET issued on a past day",
      description:
        "Returns the yellow, orange and red warnings AEMET issued on one past day for an autonomous community or for Spain, merging the updates of that day. Use it to check what was warned about before a storm, a heat wave or a flood. For the warnings in force now, use get_warnings.",
      inputSchema,
    },
    async ({ date, area, minSeverity = "Moderate" }) => {
      try {
        const { code, key } = resolveCapArea(area);
        const files = await readArchive(client, date);
        if (files.length === 0)
          return errorContent(`AEMET's archive has no bulletins for ${date}.`);
        const wanted = new Set<string>(LEVELS.slice(LEVELS.indexOf(minSeverity)));
        const inArea = (filename: string) => code === "esp" || filename.includes(`_AFAZ${code}`);
        const rows = new Map<string, Row>();
        let cancellations = 0;
        for (const file of files) {
          for (const { alert } of await file.read(inArea)) {
            if (alert.msgType === "Cancel") {
              cancellations += 1;
              continue;
            }
            const info = alert.info.find((i) => i.language.startsWith("es")) ?? alert.info[0];
            if (info && wanted.has(info.severity)) addRow(rows, info);
          }
        }
        const note =
          cancellations > 0
            ? `\n\nAEMET also issued ${cancellations} cancellation messages that day, so some of these warnings may have ended early.`
            : "";
        return textContent(`${formatRows([...rows.values()], date, capAreaName(key))}${note}`);
      } catch (err) {
        if (err instanceof ResolutionError) return resolutionErrorContent(err);
        throw err;
      }
    },
  );
}

async function readArchive(client: AemetClient, date: string) {
  try {
    return await client.warnings.archive(`${date}T00:00:00UTC`, `${date}T23:59:59UTC`);
  } catch (err) {
    if (err instanceof AemetNotFoundError) return [];
    throw err;
  }
}

function addRow(rows: Map<string, Row>, info: CapInfo): void {
  const id = [info.event, info.severity, info.onset ?? info.effective, info.expires].join("|");
  const row = rows.get(id) ?? { info, zones: new Set<string>() };
  for (const zone of info.area) row.zones.add(zone.areaDesc);
  rows.set(id, row);
}

function formatRows(rows: Row[], date: string, where: string): string {
  if (rows.length === 0) {
    return `AEMET issued no warnings of that level for ${where} on ${date}.`;
  }
  const sorted = rows.sort(
    (a, b) =>
      LEVELS.indexOf(b.info.severity as (typeof LEVELS)[number]) -
        LEVELS.indexOf(a.info.severity as (typeof LEVELS)[number]) ||
      startOf(a.info).localeCompare(startOf(b.info)),
  );
  const lines = sorted.slice(0, MAX_ROWS).map(({ info, zones }) => {
    const colour = COLOURS[info.severity as (typeof LEVELS)[number]];
    return `[${colour}] ${info.event}\n  ${startOf(info)} → ${info.expires ?? "n/a"}\n  zones: ${[...zones].sort().join("; ")}`;
  });
  const rest = rows.length > MAX_ROWS ? `\n\n… and ${rows.length - MAX_ROWS} more.` : "";
  return `Warnings issued for ${where} on ${date}: ${rows.length}\n\n${lines.join("\n\n")}${rest}`;
}

function startOf(info: CapInfo): string {
  return info.onset ?? info.effective ?? "n/a";
}
