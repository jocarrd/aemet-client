import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ResolutionError } from "../resolve.js";

export type ToolResult = CallToolResult;

export function errorContent(message: string): ToolResult {
  return {
    isError: true,
    content: [{ type: "text", text: message }],
  };
}

export function textContent(text: string): ToolResult {
  return {
    content: [{ type: "text", text }],
  };
}

export function resolutionErrorContent(err: ResolutionError): ToolResult {
  const message = err.message.endsWith(".") ? err.message : `${err.message}.`;
  return errorContent(err.hint ? `${message} ${err.hint}` : message);
}

export const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DAY_MS = 86_400_000;

export function staleNotice(issuedAt: string | undefined, now: Date = new Date()): string {
  if (!issuedAt) return "";
  const days = Math.floor(
    (now.getTime() - Date.parse(`${issuedAt.slice(0, 10)}T00:00:00Z`)) / DAY_MS,
  );
  if (!Number.isFinite(days) || days <= 1) return "";
  return `NOTE: this text is out of date. AEMET issued it on ${issuedAt.slice(0, 10)}, ${days} days ago, and has not replaced it.\n\n`;
}
