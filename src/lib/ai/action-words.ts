import { formatDate } from "@/lib/format";

/*
 * What a person reads before approving an AI's action: what it asked for and
 * the record it acts on, as short "name: value" lines.
 */

export type ActionLine = { label: string; value: string };

/** Sent with a call but not part of what's asked. */
const NOT_ASKED = new Set(["confirmHash", "previewHash", "idempotencyKey"]);
const MAX_LINES = 80;
const MAX_ENTRIES = 30;
const MAX_VALUE = 500;

/** "voidDate" as "Void date", "invoiceId" as "Invoice ID". */
export function labelFor(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase().replace(/\bid\b/g, "ID").replace(/\bids\b/g, "IDs").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

type Scalar = string | number | boolean;
const isScalar = (value: unknown): value is Scalar => ["string", "number", "boolean"].includes(typeof value);

function scalarText(value: Scalar): string {
  if (typeof value === "boolean") return value ? "yes" : "no";
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  return text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE)}…` : text;
}

/** An entry of a list on one line: "account code 4000, debit 100.00". */
function entryText(entry: unknown): string {
  if (isScalar(entry)) return scalarText(entry);
  if (Array.isArray(entry)) return entry.map(entryText).filter(Boolean).join("; ");
  if (!entry || typeof entry !== "object") return "";
  return Object.entries(entry)
    .map(([name, value]) => [labelFor(name).replace(/^./, (letter) => letter.toLowerCase()), entryText(value)])
    .filter(([, text]) => text !== "")
    .map(([name, text]) => `${name} ${text}`)
    .join(", ")
    .slice(0, MAX_VALUE);
}

function linesOf(value: Record<string, unknown>, showEmpty: boolean): ActionLine[] {
  const lines: ActionLine[] = [];
  for (const [name, entry] of Object.entries(value)) {
    if (NOT_ASKED.has(name) || entry === undefined) continue;
    const label = labelFor(name);
    if (entry === null || entry === "") {
      if (showEmpty) lines.push({ label, value: "none" });
    } else if (isScalar(entry)) lines.push({ label, value: scalarText(entry) });
    else if (Array.isArray(entry)) {
      const shown = entry.slice(0, MAX_ENTRIES).map(entryText);
      const more = entry.length > shown.length ? [`and ${entry.length - shown.length} more`] : [];
      if (entry.every(isScalar)) {
        if (entry.length > 0 || showEmpty) lines.push({ label, value: [...shown, ...more].join(", ") || "none" });
      } else [...shown, ...more].filter(Boolean).forEach((text, index) => lines.push({ label: index === 0 ? label : "", value: text }));
    } else if (typeof entry === "object") lines.push(...linesOf(entry as Record<string, unknown>, showEmpty));
  }
  return lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES), { label: "", value: `and ${lines.length - MAX_LINES} more` }] : lines;
}

/** What the AI asked for: every argument it sent, with "none" for one it asked to clear. */
export function askedLines(args: Record<string, unknown>): ActionLine[] {
  return linesOf(args, true);
}

/** The record a request acts on, from its tool's preview. Empty when the preview names nothing. */
export function recordLines(preview: unknown): ActionLine[] {
  return preview && typeof preview === "object" && !Array.isArray(preview) ? linesOf(preview as Record<string, unknown>, false) : [];
}
