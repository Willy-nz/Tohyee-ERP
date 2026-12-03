import { PDFDocument } from "pdf-lib";
import { ValidationError } from "@/lib/errors";

/*
 * Reading a PDF a part at a time, for an AI that can't take a big file in
 * one answer: its words page by page, or a few of its pages as a smaller
 * PDF (for a map, a table or a scan, where the words alone don't say it).
 */

/** At most this many pages are cut out into one smaller PDF. */
export const MAX_PDF_PAGES_AT_ONCE = 10;

/** A PDF's words, each page under a "## Page n" line, and how many pages it has. A scan has pages but no words. */
export async function pdfText(content: Buffer): Promise<{ text: string; pages: number }> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const read = await extractText(await getDocumentProxy(new Uint8Array(content)), { mergePages: false });
    const pages = Array.isArray(read.text) ? read.text : [String(read.text)];
    return { text: pages.map((page, index) => `## Page ${index + 1}\n${page.trim()}`).join("\n\n"), pages: read.totalPages };
  } catch {
    throw new ValidationError("That PDF couldn't be read: it may be damaged or locked with a password.");
  }
}

/** Reads "3" or "2-5" as first and last page numbers, counted from 1. */
export function pageRange(input: unknown): { first: number; last: number } {
  const match = /^\s*(\d{1,5})\s*(?:-\s*(\d{1,5})\s*)?$/.exec(typeof input === "number" ? String(input) : typeof input === "string" ? input : "");
  if (!match) throw new ValidationError('Give pages as one page ("3") or a run of pages ("2-5").');
  const first = Number(match[1]);
  const last = match[2] === undefined ? first : Number(match[2]);
  if (first < 1 || last < first) throw new ValidationError('Give pages as one page ("3") or a run of pages ("2-5"), counted from 1.');
  if (last - first + 1 > MAX_PDF_PAGES_AT_ONCE) throw new ValidationError(`At most ${MAX_PDF_PAGES_AT_ONCE} pages at a time.`);
  return { first, last };
}

/** Some of a PDF's pages as a PDF of their own. */
export async function pdfPages(content: Buffer, range: { first: number; last: number }): Promise<{ content: Buffer; pages: number }> {
  let source: PDFDocument;
  try {
    source = await PDFDocument.load(content, { ignoreEncryption: true });
  } catch {
    throw new ValidationError("That PDF couldn't be read: it may be damaged or locked with a password.");
  }
  const pages = source.getPageCount();
  if (range.first > pages) throw new ValidationError(`That PDF has ${pages} page${pages === 1 ? "" : "s"}.`);
  const last = Math.min(range.last, pages);
  const cut = await PDFDocument.create();
  const indexes = Array.from({ length: last - range.first + 1 }, (_, index) => range.first - 1 + index);
  for (const page of await cut.copyPages(source, indexes)) cut.addPage(page);
  return { content: Buffer.from(await cut.save()), pages };
}
