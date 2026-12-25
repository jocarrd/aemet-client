export interface TextBulletin {
  title: string;
  issuedAt?: string;
  validity?: string;
  text: string;
}

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const AGENCY_RE = /^agencia estatal de meteorolog[ií]a$/iu;
const DATE_RE = /(\d{1,2})\s+de\s+(\p{L}+)\s+de\s+(\d{4})(?:\s+a\s+las\s+(\d{1,2}):(\d{2}))?/iu;
const VALIDITY_RE = /^(?:predicción|información) válida (.+)$/imu;

export function parseTextBulletin(raw: string): TextBulletin {
  const text = raw.replace(/\r/g, "").trim();
  const title =
    text
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line !== "" && !AGENCY_RE.test(line)) ?? "";
  const issuedAt = parseIssuedAt(text);
  const validity = VALIDITY_RE.exec(text)?.[1]?.trim();
  return {
    title,
    ...(issuedAt !== undefined ? { issuedAt } : {}),
    ...(validity !== undefined ? { validity } : {}),
    text,
  };
}

function parseIssuedAt(text: string): string | undefined {
  const match = DATE_RE.exec(text);
  if (!match) return undefined;
  const [, day, month, year, hour, minute] = match;
  const monthIndex = MONTHS.indexOf((month ?? "").toLowerCase());
  if (monthIndex === -1) return undefined;
  const date = `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
  return hour !== undefined ? `${date}T${pad(hour)}:${minute}` : date;
}

function pad(value: string | number | undefined): string {
  return String(value).padStart(2, "0");
}
