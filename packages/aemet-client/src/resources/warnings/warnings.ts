import { AemetError } from "../../errors.js";
import type { RequestOptions } from "../../transport.js";
import { readArchive } from "../../utils/archive.js";
import { toAemetDate, toAemetEndDate, type AemetDateInput } from "../../utils/date.js";
import { Resource } from "../base.js";
import { parseCapXml } from "./cap.js";
import type { TarEntry } from "./tar.js";
import type { CapArchiveFile, CapAreaCode, CapDocument } from "./types.js";

const AREA_RE = /^(esp|\d{2})$/;
const ARCHIVE_START = "2018-06-18T00:00:00UTC";
const ISSUED_RE = /_(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})_/;

export class WarningsResource extends Resource {
  async latest(area: CapAreaCode, options: RequestOptions = {}): Promise<CapDocument[]> {
    assertArea(area);
    const { bytes } = await this.file(
      `/avisos_cap/ultimoelaborado/area/${area}`,
      "CAP archive",
      options,
    );
    return toCapDocuments(await readArchive(bytes));
  }

  async archive(
    from: AemetDateInput,
    to: AemetDateInput,
    options: RequestOptions = {},
  ): Promise<CapArchiveFile[]> {
    const fromStr = toAemetDate(from);
    const toStr = toAemetEndDate(to);
    if (toStr < fromStr) {
      throw new AemetError(`to (${toStr}) must be >= from (${fromStr}).`);
    }
    if (fromStr < ARCHIVE_START) {
      throw new AemetError(`AEMET's warning archive starts on ${ARCHIVE_START}.`);
    }
    const { bytes } = await this.file(
      `/avisos_cap/archivo/fechaini/${fromStr}/fechafin/${toStr}`,
      "CAP archive",
      options,
    );
    return (await readArchive(bytes)).map(toArchiveFile);
  }
}

function toArchiveFile(entry: TarEntry): CapArchiveFile {
  const issuedAt = parseIssuedAt(entry.name);
  return {
    filename: entry.name,
    ...(issuedAt !== undefined ? { issuedAt } : {}),
    read: async (filter) => {
      if (entry.name.toLowerCase().endsWith(".xml")) return toCapDocuments([entry], filter);
      return toCapDocuments(await readArchive(entry.content), filter);
    },
  };
}

function toCapDocuments(
  entries: TarEntry[],
  filter: (filename: string) => boolean = () => true,
): CapDocument[] {
  const decoder = new TextDecoder("utf-8");
  return entries
    .filter((entry) => entry.name.toLowerCase().endsWith(".xml") && filter(entry.name))
    .map((entry) => {
      const raw = decoder.decode(entry.content);
      return { filename: entry.name, raw, alert: parseCapXml(raw) };
    });
}

function parseIssuedAt(filename: string): string | undefined {
  const match = ISSUED_RE.exec(filename);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second] = match;
  return `${year}-${month}-${day}T${hour}:${minute}:${second}Z`;
}

function assertArea(area: string): void {
  if (!AREA_RE.test(area)) {
    throw new AemetError(
      `Invalid CAP area code: ${JSON.stringify(area)}. Expected "esp" or a 2-digit code.`,
    );
  }
}
