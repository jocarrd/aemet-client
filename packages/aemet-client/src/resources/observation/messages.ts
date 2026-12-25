import { parseJsonFile } from "../../utils/archive.js";
import type { TarEntry } from "../warnings/tar.js";

export const MESSAGE_TYPES = {
  climat: "climat",
  synop: "synop",
  temp: "temp",
} as const;

export type MessageType = (typeof MESSAGE_TYPES)[keyof typeof MESSAGE_TYPES];

export interface BufrElement {
  key: string;
  value: unknown;
  index?: number;
  code?: string;
  units?: string;
  scale?: number;
  reference?: number;
  width?: number;
}

export type BufrNode = BufrElement | BufrNode[];

export interface BufrDocument {
  messages: BufrNode[];
}

export interface ObservationMessageFile {
  filename: string;
  read(): BufrDocument;
}

export function toMessageFiles(entries: TarEntry[]): ObservationMessageFile[] {
  return entries
    .filter((entry) => entry.name.toLowerCase().endsWith(".json"))
    .map((entry) => ({
      filename: entry.name,
      read: () => parseJsonFile<BufrDocument>(entry),
    }));
}
