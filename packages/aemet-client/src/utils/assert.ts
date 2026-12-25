import { AemetError } from "../errors.js";

const IDEMA_RE = /^[A-Z0-9]{3,6}$/i;
const MUNICIPIO_RE = /^\d{5}$/;

export function assertOneOf(value: unknown, allowed: Iterable<unknown>, label: string): void {
  const values = [...allowed];
  if (!values.includes(value)) {
    throw new AemetError(
      `Invalid ${label}: ${JSON.stringify(value)}. Expected one of ${values.join(", ")}.`,
    );
  }
}

export function assertIdema(idema: string): void {
  if (!IDEMA_RE.test(idema)) {
    throw new AemetError(
      `Invalid station idema: ${JSON.stringify(idema)}. Expected 3-6 alphanumeric characters.`,
    );
  }
}

export function assertMunicipio(municipio: string): void {
  if (!MUNICIPIO_RE.test(municipio)) {
    throw new AemetError(
      `Invalid municipio code: ${JSON.stringify(municipio)}. Expected 5 digits (INE format), e.g. "28079".`,
    );
  }
}
