export function parseSemicolonCsv(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) =>
      line.split(";").map((cell) =>
        cell
          .trim()
          .replace(/^"(.*)"$/, "$1")
          .trim(),
      ),
    );
}

export function parseShortDate(value: string | undefined): string | undefined {
  const match = /^(\d{2})[-/](\d{2})[-/](\d{2}|\d{4})$/.exec(value ?? "");
  if (!match) return undefined;
  const [, day, month, year] = match;
  return `${year!.length === 2 ? `20${year}` : year}-${month}-${day}`;
}

export function toNumber(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : undefined;
}
