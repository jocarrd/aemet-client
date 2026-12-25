import type { AemetClient } from "../index.js";

export interface Writer {
  write: (chunk: string | Uint8Array) => unknown;
}

export interface CliFlags {
  "api-key"?: string;
  json?: boolean;
  hourly?: boolean;
  days?: string;
  day?: string;
  period?: string;
  from?: string;
  to?: string;
  download?: boolean;
  help?: boolean;
  version?: boolean;
}

export interface CommandContext {
  client: AemetClient;
  args: string[];
  flags: CliFlags;
  stdout: Writer;
}

export type Command = (ctx: CommandContext) => Promise<void>;
