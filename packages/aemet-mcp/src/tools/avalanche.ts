import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AVALANCHE_AREAS, type AemetClient } from "aemet-client";
import { staleNotice, textContent } from "./shared.js";

const AREAS = {
  catalan: AVALANCHE_AREAS.pirineoCatalan,
  navarro_aragones: AVALANCHE_AREAS.pirineoNavarroYAragones,
} as const;

const inputSchema = {
  area: z
    .enum(["catalan", "navarro_aragones"])
    .describe(
      "'catalan' for the Catalan Pyrenees, 'navarro_aragones' for the Navarre and Aragon Pyrenees. AEMET publishes no other area.",
    ),
};

export function registerAvalancheTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_avalanche_bulletin",
    {
      title: "Avalanche bulletin for the Pyrenees",
      description:
        "Returns AEMET's avalanche bulletin (in Spanish): danger level on the European 1-5 scale, state of the snowpack, expected avalanche problems and mountain weather. Bulletins are only issued during the snow season; outside it AEMET keeps serving the last one, so check the issue date. Always pass on the full danger description, and never present it as a guarantee of safety.",
      inputSchema,
    },
    async ({ area }) => {
      const bulletin = await client.mountain.avalanche(AREAS[area]);
      return textContent(`${staleNotice(bulletin.issuedAt)}${bulletin.text}`);
    },
  );
}
