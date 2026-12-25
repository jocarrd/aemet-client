import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  OZONE_PROFILE_STATIONS,
  type AemetClient,
  type OzoneProfile,
  type OzoneProfileLevel,
} from "aemet-client";
import { textContent } from "./shared.js";

const PROFILE_NAMES = { peninsula: "Mainland (Madrid)", canarias: "Canary Islands" } as const;

export function registerOzoneTool(server: McpServer, client: AemetClient): void {
  server.registerTool(
    "get_ozone_layer",
    {
      title: "Ozone layer over Spain",
      description:
        "Returns AEMET's measurements of the ozone layer: the daily mean total column at its ground stations and the summary of the latest weekly ozone sondes (total column and height of the ozone maximum). This is stratospheric ozone in Dobson units, not surface pollution; for that, use get_air_quality.",
      inputSchema: {},
    },
    async () => {
      const totals = await client.ozone.totals();
      const measured = totals.stations.filter((s) => s.ozone !== undefined);
      const lines = [`Total ozone column on ${totals.date ?? "n/a"}`];
      if (measured.length === 0) lines.push("  AEMET published no station values for that day.");
      for (const { name, idema, ozone } of measured)
        lines.push(`  ${name} (${idema}): ${ozone} DU`);
      for (const station of Object.values(OZONE_PROFILE_STATIONS)) {
        lines.push("", ...formatProfile(await client.ozone.profile(station)));
      }
      return textContent(lines.join("\n"));
    },
  );
}

function formatProfile(profile: OzoneProfile): string[] {
  const peak = profile.levels.reduce<OzoneProfileLevel | undefined>(
    (best, level) =>
      !best || level.ozonePartialPressure > best.ozonePartialPressure ? level : best,
    undefined,
  );
  const lines = [
    `Ozone sonde, ${PROFILE_NAMES[profile.station]}, launched ${profile.launchedAt ?? "n/a"}`,
  ];
  if (profile.integratedOzone !== undefined) {
    lines.push(`  Integrated ozone: ${profile.integratedOzone.toFixed(0)} DU`);
  }
  if (profile.residualOzone !== undefined) {
    lines.push(`  Residual above the burst: ${profile.residualOzone.toFixed(0)} DU`);
  }
  if (peak) {
    lines.push(
      `  Maximum: ${peak.ozonePartialPressure} mPa at ${(peak.height / 1000).toFixed(1)} km (${peak.pressure} hPa)`,
    );
  }
  return lines;
}
