/** Something wrong with a file or a row of it, in words for the person who chose it. */
export class RowError extends Error {}

/** Decodes a file as UTF-8, falling back to Windows-1252 (common for bank exports). */
export function decodeText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return text.replace(/^﻿/, "");
}

/** Splits CSV (or semicolon, tab or pipe separated) text into rows, following RFC 4180 quoting. */
export function parseDelimited(text: string, options: { keepBlankRows?: boolean } = {}): string[][] {
  const sample = text.split(/\r?\n/).slice(0, 30);
  const delimiter = [",", ";", "\t", "|"]
    .map((candidate) => {
      const counts = sample.filter(Boolean).map((line) => line.split(candidate).length);
      const common = counts.length ? Math.max(...counts) : 1;
      const agreeing = counts.filter((count) => count === common && count > 1).length;
      return { candidate, agreeing, common };
    })
    .sort((a, b) => b.agreeing - a.agreeing || b.common - a.common)[0].candidate;

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  /** Nothing but spaces in the field so far. */
  let blank = true;
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
          blank = field.trim() === "";
        }
      } else {
        field += char;
      }
    } else if (char === '"' && blank) {
      field = "";
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
      blank = true;
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      blank = true;
    } else {
      field += char;
      if (blank && char.trim() !== "") blank = false;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Imports keep blank rows so the row numbers they report are the spreadsheet's.
  return options.keepBlankRows ? rows : rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}
