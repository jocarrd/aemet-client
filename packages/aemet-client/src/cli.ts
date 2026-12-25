import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { COMMANDS } from "./cli/commands.js";
import type { CliFlags, Writer } from "./cli/types.js";
import { AemetClient, AemetError, type AemetClientConfig } from "./index.js";

export interface CliDeps {
  createClient?: (config: AemetClientConfig) => AemetClient;
  stdout?: Writer;
  stderr?: Writer;
}

const HELP = `aemet-client — command-line interface for the AEMET OpenData API

Usage:
  aemet-client <command> [arguments] [options]

Forecasts:
  forecast <municipality>       Daily forecast, by name or INE code
                                  --days <1-7>    Days to print (default 7)
                                  --hourly        Hour by hour, about 40 h
  text [place]                  Forecast written by AEMET's forecasters for
                                Spain, a region, a province or an island
                                  --period today|tomorrow|day-after|medium|trend
  warnings <region>             Active warnings ("La Rioja", "esp" or a code)
  uv [city]                     Clear-sky maximum UV index
                                  --day <0-4>     Days ahead (default 0)
  avalanche <area>              Avalanche bulletin: catalan, navarro-aragones
  beach <beach>                 Beach forecast, by name, municipality or code

Observations and climate:
  station <place|idema>         Last 12 h at a station, or the nearest one
  stations                      Every reporting station
  climate <place|idema>         Daily climate values
                                  --from, --to    YYYY-MM-DD (required)
  records <place|idema>         All-time records by month

Images (print the URL, or the bytes with --download):
  radar [regional-code]         Radar
  map analysis                  Surface pressure analysis
  map lightning                 Lightning strikes
  map fire [canarias]           Fire risk, --day <0-7>
  map sst | vegetation          Satellite products

Options (any command):
  --api-key <key>               AEMET API key (overrides AEMET_API_KEY)
  --json                        Print raw JSON instead of a summary
  --version, -v                 Print the version
  --help, -h                    Show this help

Examples:
  aemet-client forecast Logroño
  aemet-client text Tenerife --period tomorrow
  aemet-client warnings "La Rioja" --json
  aemet-client climate Madrid --from 2026-01-01 --to 2026-01-31
  aemet-client map lightning --download > lightning.gif
`;

export async function run(argv: string[], deps: CliDeps = {}): Promise<number> {
  const stdout = deps.stdout ?? process.stdout;
  const stderr = deps.stderr ?? process.stderr;
  const createClient = deps.createClient ?? ((cfg: AemetClientConfig) => new AemetClient(cfg));

  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        "api-key": { type: "string" },
        json: { type: "boolean", default: false },
        hourly: { type: "boolean", default: false },
        days: { type: "string" },
        day: { type: "string" },
        period: { type: "string" },
        from: { type: "string" },
        to: { type: "string" },
        download: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
        version: { type: "boolean", short: "v", default: false },
      },
    });
  } catch (error) {
    stderr.write(`${(error as Error).message}\n\n${HELP}`);
    return 2;
  }

  const flags = parsed.values as CliFlags;
  const [name, ...args] = parsed.positionals;

  if (flags.version) {
    stdout.write(`${packageVersion()}\n`);
    return 0;
  }

  if (flags.help || !name) {
    stdout.write(HELP);
    return 0;
  }

  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!command) {
    stderr.write(`Unknown command: ${name}\n\n${HELP}`);
    return 2;
  }

  try {
    const client = createClient({
      ...(flags["api-key"] !== undefined ? { apiKey: flags["api-key"] } : {}),
    });
    await command({ client, args, flags, stdout });
    return 0;
  } catch (error) {
    if (error instanceof AemetError) {
      stderr.write(`${error.name}: ${error.message}\n`);
      if (error.description !== undefined) stderr.write(`  AEMET says: ${error.description}\n`);
      if (error.status !== undefined) stderr.write(`  status: ${error.status}\n`);
      if (error.endpoint !== undefined) stderr.write(`  endpoint: ${error.endpoint}\n`);
      return 1;
    }
    stderr.write(`Unexpected error: ${(error as Error).message}\n`);
    return 1;
  }
}

function packageVersion(): string {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as { version: string };
  return manifest.version;
}

function isEntryPoint(): boolean {
  const script = process.argv[1];
  if (!script) return false;
  try {
    return realpathSync(script) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  process.stdout.on("error", (error: NodeJS.ErrnoException) => {
    process.exit(error.code === "EPIPE" ? 0 : 1);
  });
  run(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      process.stderr.write(`Fatal: ${(error as Error).message}\n`);
      process.exitCode = 1;
    },
  );
}
