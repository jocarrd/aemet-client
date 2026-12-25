import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AemetClient } from "aemet-client";
import { provinceName } from "aemet-client/data";
import { ResolutionError, resolveMunicipality } from "../resolve.js";
import { errorContent, resolutionErrorContent, textContent } from "./shared.js";

const inputSchema = {
  location: z
    .string()
    .min(1)
    .describe("Spanish municipality, by name ('Haro') or by 5-digit INE code ('26071')."),
};

export function registerMunicipalityTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_municipality",
    {
      title: "Municipality data from AEMET's register",
      description:
        "Returns what AEMET's register holds about a Spanish municipality: official name, INE code, province, altitude, population and coordinates. Also lists other municipalities with a similar name, which helps when a name is ambiguous.",
      inputSchema,
    },
    async ({ location }) => {
      try {
        const place = resolveMunicipality(location);
        const [record] = await client.municipalities.get(place.ineCode);
        if (!record) return errorContent(`AEMET's register has no entry for ${place.name}.`);
        const lines = [
          `${record.nombre} (${provinceName(place.ineCode) ?? "n/a"})`,
          `  INE code: ${place.ineCode}`,
          `  Altitude: ${record.altitud} m`,
          `  Population: ${record.num_hab}`,
          `  Coordinates: ${record.latitud_dec}, ${record.longitud_dec}`,
        ];
        if (place.alternatives) {
          const others = place.alternatives.map(
            (m) => `${m.name} (${provinceName(m.ineCode) ?? "?"}, ${m.ineCode})`,
          );
          lines.push(`  Similar names: ${others.join("; ")}`);
        }
        return textContent(lines.join("\n"));
      } catch (err) {
        if (err instanceof ResolutionError) return resolutionErrorContent(err);
        throw err;
      }
    },
  );
}
