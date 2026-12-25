import { AemetInvalidResponseError } from "../errors.js";
import { gunzip, isGzip } from "../resources/warnings/gzip.js";
import { parseTar, type TarEntry } from "../resources/warnings/tar.js";

const LATIN_9_BYTES: Record<string, number> = {
  "€": 0xa4,
  Š: 0xa6,
  š: 0xa8,
  Ž: 0xb4,
  ž: 0xb8,
  Œ: 0xbc,
  œ: 0xbd,
  Ÿ: 0xbe,
};

export async function readArchive(bytes: Uint8Array): Promise<TarEntry[]> {
  const tar = isGzip(bytes) ? await gunzip(bytes) : bytes;
  return parseTar(tar).filter((entry) => entry.type === "file");
}

export function parseJsonFile<T>(entry: TarEntry): T {
  const text = new TextDecoder("utf-8").decode(entry.content);
  try {
    return JSON.parse(text) as T;
  } catch (cause) {
    throw new AemetInvalidResponseError(`Archive entry ${entry.name} is not valid JSON.`, {
      cause,
    });
  }
}

export function repairMojibake(value: string): string {
  if (!/[ÃÂ]/.test(value)) return value;
  const bytes = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i += 1) {
    const code = LATIN_9_BYTES[value.charAt(i)] ?? value.charCodeAt(i);
    if (code > 0xff) return value;
    bytes[i] = code;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return value;
  }
}
