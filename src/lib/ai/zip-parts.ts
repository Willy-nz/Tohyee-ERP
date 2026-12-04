import yauzl from "yauzl";
import { ValidationError } from "@/lib/errors";

/*
 * Opening a zip for the AI: an emailed report often comes as a zip with a
 * PDF or two inside. The AI is told what's inside, then reads one file from
 * it the same way it reads any other attachment. Nothing is unpacked to
 * disk, and a zip that unpacks to far more than it looks is refused.
 */

export const MAX_ZIP_FILES = 200;
/** One file read out of a zip can be this big at most. */
export const MAX_ZIP_FILE_BYTES = 30_000_000;

export type ZipFile = { name: string; size: number };

const TYPES: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", csv: "text/csv", tsv: "text/tab-separated-values", txt: "text/plain", json: "application/json", xml: "application/xml", zip: "application/zip" };

/** True for a file that is a zip by its name or type (an Excel file is a zip inside, but isn't one here). */
export function isZip(name: string, contentType: string): boolean {
  return /\.zip$/i.test(name) || contentType === "application/zip" || contentType === "application/x-zip-compressed";
}

/** A file's type by its name's ending; "application/octet-stream" when it isn't one known here. */
export function typeByName(name: string): string {
  return TYPES[name.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
}

function walk<T>(bytes: Buffer, visit: (entry: yauzl.Entry, zip: yauzl.ZipFile, done: (value: T) => void, fail: (error: Error) => void) => void, atEnd: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(bytes, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error || !zip) return reject(new ValidationError("That zip file can't be opened."));
      let entries = 0;
      zip.on("error", () => reject(new ValidationError("That zip file is damaged.")));
      zip.on("end", () => resolve(atEnd()));
      zip.on("entry", (entry: yauzl.Entry) => {
        entries += 1;
        if (entries > MAX_ZIP_FILES) {
          zip.close();
          return reject(new ValidationError(`That zip has more than ${MAX_ZIP_FILES} files in it.`));
        }
        visit(entry, zip, resolve, reject);
      });
      zip.readEntry();
    });
  });
}

/** The files in a zip (folders left out), with each one's unpacked size. */
export async function zipFiles(bytes: Buffer): Promise<ZipFile[]> {
  const files: ZipFile[] = [];
  return walk<ZipFile[]>(
    bytes,
    (entry, zip) => {
      if (!entry.fileName.endsWith("/")) files.push({ name: entry.fileName, size: entry.uncompressedSize });
      zip.readEntry();
    },
    () => files,
  );
}

/** One file out of a zip, by its name as zipFiles gives it. */
export async function zipFile(bytes: Buffer, nameInput: unknown): Promise<Buffer> {
  const name = String(nameInput ?? "");
  const found = await walk<Buffer | null>(
    bytes,
    (entry, zip, done, fail) => {
      if (entry.fileName !== name || entry.fileName.endsWith("/")) return zip.readEntry();
      if (entry.uncompressedSize > MAX_ZIP_FILE_BYTES) {
        zip.close();
        return fail(new ValidationError(`${name} unpacks to ${(entry.uncompressedSize / 1_000_000).toFixed(1)} MB: files over ${MAX_ZIP_FILE_BYTES / 1_000_000} MB in a zip aren't read.`));
      }
      zip.openReadStream(entry, (streamError, stream) => {
        if (streamError || !stream) return fail(new ValidationError(`${name} in that zip can't be read.`));
        const chunks: Buffer[] = [];
        stream.on("data", (chunk: Buffer) => chunks.push(chunk));
        stream.on("error", () => fail(new ValidationError(`${name} in that zip can't be read.`)));
        stream.on("end", () => {
          zip.close();
          done(Buffer.concat(chunks));
        });
      });
    },
    () => null,
  );
  if (!found) throw new ValidationError(`There's no file called ${name} in that zip. Read the attachment without \`file\` to see what's in it.`);
  return found;
}
