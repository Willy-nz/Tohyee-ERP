import { inflateRawSync } from "node:zlib";
import { SaxesParser } from "saxes";
import { RowError } from "@/lib/spreadsheets/delimited";

/**
 * A small reader for Excel .xlsx files: the first worksheet's cells as text,
 * row by row. An .xlsx file is a zip of XML files; this reads the zip's
 * central directory, inflates the parts it needs with Node's zlib, and reads
 * shared strings and cell values with a streaming parser. Dates stay as Excel serial numbers, which
 * the date reader understands. Formulas give their last calculated value.
 * Older binary .xls files aren't supported.
 */

const MAX_ENTRY_BYTES = 50 * 1024 * 1024;
/** Everything inflated from one file together. */
const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
/** Excel's own limits: column XFD and row 1,048,576. */
const MAX_COLUMNS = 16_384;
/** More rows than any statement or import Tohyee reads (imports stop at 5,000). */
export const MAX_XLSX_ROWS = 100_000;
/** Cells kept in all, so a few rows can't claim the last column each and use up memory. */
const MAX_CELLS = 2_000_000;
/** How deeply elements can sit inside each other. Real sheets use about ten levels. */
const MAX_DEPTH = 100;
/** Small faults a parser can read past (a stray control character, say) before the file counts as damaged. */
const MAX_XML_FAULTS = 1000;

type ZipEntry = { method: number; compressedSize: number; size: number; localOffset: number };

/** The zip's parts Tohyee may read, unpacked only when asked for. */
function readZip(bytes: Buffer): (name: string) => Buffer | undefined {
  let end = -1;
  for (let index = bytes.length - 22; index >= Math.max(0, bytes.length - 65_557); index -= 1) {
    if (bytes.readUInt32LE(index) === 0x06054b50) {
      end = index;
      break;
    }
  }
  if (end < 0) throw new RowError("This isn't an .xlsx file (it isn't a zip archive). Older .xls files aren't supported: save it as .xlsx or CSV.");
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  const entries = new Map<string, ZipEntry>();
  for (let entry = 0; entry < count; entry += 1) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50) throw new RowError("The .xlsx file is damaged.");
    const method = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const size = bytes.readUInt32LE(offset + 24);
    const nameLength = bytes.readUInt16LE(offset + 28);
    const extraLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const localOffset = bytes.readUInt32LE(offset + 42);
    const name = bytes.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
    offset += 46 + nameLength + extraLength + commentLength;
    if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)) continue;
    entries.set(name, { method, compressedSize, size, localOffset });
  }
  let inflated = 0;
  const cache = new Map<string, Buffer>();
  return (name) => {
    const cached = cache.get(name);
    if (cached) return cached;
    const entry = entries.get(name);
    if (!entry) return undefined;
    if (entry.size > MAX_ENTRY_BYTES || inflated + entry.size > MAX_TOTAL_BYTES) throw new RowError("The spreadsheet is too large to import.");
    if (entry.localOffset + 30 > bytes.length) throw new RowError("The .xlsx file is damaged.");
    const localNameLength = bytes.readUInt16LE(entry.localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(entry.localOffset + 28);
    const start = entry.localOffset + 30 + localNameLength + localExtraLength;
    const data = bytes.subarray(start, start + entry.compressedSize);
    let out: Buffer;
    try {
      if (entry.method === 0) out = Buffer.from(data);
      else if (entry.method === 8) out = inflateRawSync(data, { maxOutputLength: Math.min(MAX_ENTRY_BYTES, MAX_TOTAL_BYTES - inflated) });
      else throw new RowError("The .xlsx file uses a compression method Tohyee can't read.");
    } catch (error) {
      if (error instanceof RowError) throw error;
      // The size in the zip's directory can lie; zlib stops at the limit.
      throw new RowError("The spreadsheet is too large to import, or damaged.");
    }
    inflated += out.length;
    cache.set(name, out);
    return out;
  };
}

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity: string) => {
    if (entity === "amp") return "&";
    if (entity === "lt") return "<";
    if (entity === "gt") return ">";
    if (entity === "quot") return '"';
    if (entity === "apos") return "'";
    const code = entity.startsWith("#x") ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

type XmlHandlers = {
  open: (name: string, attributes: Record<string, string>, selfClosing: boolean) => void;
  text?: (text: string) => void;
  close?: (name: string) => void;
};

/** Reads one of the file's XML parts from start to end, giving each element by its name without a prefix. */
function readXml(xml: string, handlers: XmlHandlers): void {
  const parser = new SaxesParser();
  const local = (name: string) => name.slice(name.indexOf(":") + 1);
  let depth = 0;
  let faults = 0;
  parser.on("error", () => {
    faults += 1;
    if (faults > MAX_XML_FAULTS) throw new RowError("The .xlsx file is damaged.");
  });
  parser.on("opentag", (tag) => {
    depth += 1;
    if (depth > MAX_DEPTH) throw new RowError("The .xlsx file is damaged.");
    handlers.open(local(tag.name), tag.attributes as Record<string, string>, tag.isSelfClosing);
  });
  parser.on("closetag", (tag) => {
    depth -= 1;
    handlers.close?.(local(tag.name));
  });
  if (handlers.text) {
    parser.on("text", handlers.text);
    parser.on("cdata", handlers.text);
  }
  parser.write(xml).close();
}

/** Where the workbook's first sheet is, from the workbook and its list of parts. */
function firstSheetPath(workbook: string, rels: string): string | null {
  let id: string | undefined;
  readXml(workbook, {
    open: (name, attributes) => {
      if (name === "sheet") id ??= Object.entries(attributes).find(([key]) => key.endsWith(":id"))?.[1];
    },
  });
  if (!id) return null;
  let target: string | undefined;
  readXml(rels, {
    open: (name, attributes) => {
      if (name === "Relationship" && attributes.Id === id) target ??= attributes.Target;
    },
  });
  if (!target) return null;
  return target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
}

/** The workbook's shared strings, in order: each is the text of its runs joined together. */
function readSharedStrings(xml: string): string[] {
  const shared: string[] = [];
  let current: string | null = null;
  let inText = false;
  readXml(xml, {
    open: (name) => {
      if (name === "si") current = "";
      else if (name === "t") inText = true;
    },
    text: (text) => {
      if (inText && current !== null) current += text;
    },
    close: (name) => {
      if (name === "t") inText = false;
      else if (name === "si" && current !== null) {
        shared.push(current);
        current = null;
      }
    },
  });
  return shared;
}

function columnIndex(reference: string): number {
  const letters = /^[A-Z]+/.exec(reference)?.[0] ?? "A";
  // Excel's last column is XFD (16,384); a longer reference can't be real.
  if (letters.length > 3) throw new RowError("The spreadsheet has a cell past Excel's last column.");
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  if (index > MAX_COLUMNS) throw new RowError("The spreadsheet has a cell past Excel's last column.");
  return index - 1;
}

function cellText(cell: { type: string | undefined; raw: string | undefined; inline: string }, shared: string[]): string {
  const { type, raw } = cell;
  if (type === "s") return shared[Number(raw)] ?? "";
  if (type === "inlineStr") return cell.inline;
  if (type === "b") return raw === "1" ? "TRUE" : "FALSE";
  if (raw === undefined) return "";
  if ((type === undefined || type === "n") && Number.isFinite(Number(raw))) {
    // Excel keeps numbers as binary floating point: 86.25 can come back as 86.250000000000014.
    return String(Number(Number(raw).toPrecision(15)));
  }
  return raw;
}

/** The first worksheet of an .xlsx file as rows of cell text. */
export function readXlsxRows(bytes: Buffer, maxRows = MAX_XLSX_ROWS): string[][] {
  const part = readZip(bytes);
  const workbook = part("xl/workbook.xml")?.toString("utf8");
  const rels = part("xl/_rels/workbook.xml.rels")?.toString("utf8");
  const sheetPath = (workbook && rels ? firstSheetPath(workbook, rels) : null) ?? "xl/worksheets/sheet1.xml";
  const sheet = /^xl\/worksheets\/[^/]+\.xml$/.test(sheetPath) ? part(sheetPath)?.toString("utf8") : undefined;
  if (!sheet) throw new RowError("The spreadsheet has no worksheet Tohyee can read.");
  const sharedXml = part("xl/sharedStrings.xml")?.toString("utf8");
  const shared = sharedXml ? readSharedStrings(sharedXml) : [];

  const rows: string[][] = [];
  let cellsKept = 0;
  let cells: string[] | null = null;
  let next = 0;
  let cell: { column: number; type: string | undefined; raw: string | undefined; inline: string } | null = null;
  let reading: "value" | "inline" | null = null;
  // Empty rows are left out at the end anyway, so the row numbers in the file aren't trusted or padded to.
  readXml(sheet, {
    open: (name, attributes, selfClosing) => {
      if (name === "row") {
        if (rows.length >= maxRows) throw new RowError(`The spreadsheet has more than ${maxRows.toLocaleString("en-NZ")} rows. Split it into smaller files.`);
        cells = [];
        next = 0;
      } else if (name === "c" && cells) {
        const column = /^[A-Z]+\d+$/.test(attributes.r ?? "") ? columnIndex(attributes.r) : next;
        next = column + 1;
        cell = { column, type: attributes.t, raw: undefined, inline: "" };
      } else if (name === "v" && cell && cell.raw === undefined && !selfClosing) {
        cell.raw = "";
        reading = "value";
      } else if (name === "t" && cell) reading = "inline";
    },
    text: (text) => {
      if (!cell || !reading) return;
      if (reading === "value") cell.raw += text;
      else cell.inline += text;
    },
    close: (name) => {
      if (name === "v" || name === "t") reading = null;
      else if (name === "c" && cell && cells) {
        cells[cell.column] = cellText(cell, shared);
        cell = null;
      } else if (name === "row" && cells) {
        cellsKept += cells.length;
        if (cellsKept > MAX_CELLS) throw new RowError("The spreadsheet is too large to import.");
        if (cells.length > 0) rows.push(Array.from(cells, (value) => value ?? ""));
        cells = null;
      }
    },
  });
  return rows.filter((row) => row.some((value) => value.trim() !== ""));
}
