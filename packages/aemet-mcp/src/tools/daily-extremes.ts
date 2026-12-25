import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  AemetNotFoundError,
  parseSpanishNumber,
  type AemetClient,
  type ClimatologyDaily,
} from "aemet-client";
import { errorContent, textContent } from "./shared.js";

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 20;
const MS_TO_KMH = 3.6;

const inputSchema = {
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .describe("Day to rank, as YYYY-MM-DD. AEMET publishes these data about four days late."),
  province: z
    .string()
    .optional()
    .describe("Limit the ranking to one province ('Huesca'). Omit it for the whole of Spain."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_LIMIT)
    .optional()
    .describe(`Stations per ranking (1-${MAX_LIMIT}, default ${DEFAULT_LIMIT}).`),
};

interface Ranking {
  title: string;
  field: "tmax" | "tmin" | "prec" | "racha";
  order: 1 | -1;
  format: (value: number) => string;
}

const RANKINGS: readonly Ranking[] = [
  { title: "Highest maximum", field: "tmax", order: -1, format: (v) => `${v}°C` },
  { title: "Lowest minimum", field: "tmin", order: 1, format: (v) => `${v}°C` },
  { title: "Most precipitation", field: "prec", order: -1, format: (v) => `${v} mm` },
  {
    title: "Strongest gust",
    field: "racha",
    order: -1,
    format: (v) => `${Math.round(v * MS_TO_KMH)} km/h`,
  },
];

export function registerDailyExtremesTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_daily_extremes",
    {
      title: "Hottest, coldest, wettest and windiest stations of a day",
      description:
        "Ranks every AEMET climatological station for one past day: highest maximum, lowest minimum, most precipitation and strongest gust, for Spain or for one province. Use it for 'where was it hottest in Spain on…' questions. The data are quality-controlled and arrive about four days late.",
      inputSchema,
    },
    async ({ date, province, limit = DEFAULT_LIMIT }) => {
      const records = await readDay(client, date);
      const query = province ? plain(province) : undefined;
      const selected = query ? records.filter((r) => plain(r.provincia) === query) : records;
      if (selected.length === 0) {
        return errorContent(
          records.length === 0
            ? `AEMET has no daily values for ${date} yet. They are published about four days late.`
            : `No station matches the province "${province}". Known provinces: ${provincesOf(records)}.`,
        );
      }
      const sections = RANKINGS.map((ranking) => formatRanking(ranking, selected, limit));
      const where = province ? (selected[0]?.provincia ?? province) : "Spain";
      return textContent(
        [`Extremes of ${date} in ${where} (${selected.length} stations)`, ...sections].join("\n\n"),
      );
    },
  );
}

async function readDay(client: AemetClient, date: string): Promise<ClimatologyDaily[]> {
  try {
    return await client.climatology.dailyAllStations(date, date);
  } catch (err) {
    if (err instanceof AemetNotFoundError) return [];
    throw err;
  }
}

function formatRanking(ranking: Ranking, records: ClimatologyDaily[], limit: number): string {
  const rows = records
    .flatMap((record) => {
      const value = parseSpanishNumber(record[ranking.field]);
      return value === undefined ? [] : [{ record, value }];
    })
    .filter(({ value }) => ranking.field !== "prec" || value > 0)
    .sort((a, b) => (a.value - b.value) * ranking.order)
    .slice(0, limit)
    .map(
      ({ record, value }, i) =>
        `  ${i + 1}. ${ranking.format(value)}  ${record.nombre} (${record.provincia}, ${record.altitud} m)`,
    );
  return [`${ranking.title}:`, ...(rows.length > 0 ? rows : ["  none"])].join("\n");
}

function provincesOf(records: ClimatologyDaily[]): string {
  return [...new Set(records.map((r) => r.provincia))].sort().join(", ");
}

function plain(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}
