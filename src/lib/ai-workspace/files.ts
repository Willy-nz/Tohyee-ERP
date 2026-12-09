import ExcelJS from "exceljs";
import { checkXlsxArchive, type XlsxLimits } from "@/lib/analytics/xlsx";
import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { checkAttachment } from "@/lib/records/file-types";
import { optionalString, requireId, requireString } from "@/lib/validation";

/*
 * Files for the AI (examples AIW3, AIW4): people drop in whatever they have,
 * in whatever shape it comes (an agent's spreadsheet, a herd export, a
 * contractor's notes), and the AI reads them and organises what it finds into
 * its own tables. Text files are read as they are; Excel workbooks are read
 * sheet by sheet as CSV. Files are archived, never deleted.
 */

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** How much text one read returns; longer files are read in parts with `offset`. */
export const READ_CHUNK = 100_000;

const TEXT_TYPES = /\.(csv|tsv|txt|json|md|xml|tab)$/i;
const EXCEL_TYPES = /\.xlsx$/i;
/** Photos left for the AI to look at and put where they belong (PIC5, AIW20): kept, never read as text. */
const IMAGE_TYPES = /\.(jpe?g|png)$/i;
const IMAGE_CONTENT_TYPES = new Set(["image/jpeg", "image/png"]);

/**
 * A workbook is checked before it's opened, as everywhere else
 * Tohyee reads Excel: no macros, encryption or unsafe parts, and it may unpack
 * to at most 64 MB, because the whole workbook is opened in memory to read
 * every sheet. Bigger workbooks can be saved as CSV instead.
 */
const AI_XLSX_LIMITS: XlsxLimits = { expandedBytes: 64 * 1024 * 1024, entries: 2000, ratio: 1000 };

export type AiFile = { id: string; fileName: string; contentType: string; sizeBytes: number; note: string | null; uploadedByEmail: string; uploadedAt: string };

type Row = { id: string; file_name: string; content_type: string; size_bytes: number; note: string | null; uploaded_by_email: string; uploaded_at: string };

const toFile = (row: Row): AiFile => ({
  id: row.id,
  fileName: row.file_name,
  contentType: row.content_type,
  sizeBytes: row.size_bytes,
  note: row.note,
  uploadedByEmail: row.uploaded_by_email,
  uploadedAt: row.uploaded_at,
});

const COLUMNS = `id::text, file_name, content_type, size_bytes, note, uploaded_by_email,
  to_char(uploaded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as uploaded_at`;

export async function listAiFiles(tx: OrgTx): Promise<AiFile[]> {
  const rows = await tx.query<Row>(`select ${COLUMNS} from ai_files where archived_at is null order by id desc limit 500`);
  return rows.rows.map(toFile);
}

/** Adds a file (AIW3): text or Excel, up to 10 MB, sent as base64. */
export async function addAiFile(tx: OrgTx, input: { fileName: unknown; contentBase64: unknown; note?: unknown }): Promise<AiFile> {
  const fileName = requireString(input.fileName, "The file name", { maxLength: 255 }).replace(/[\\/]/g, "_");
  if (!TEXT_TYPES.test(fileName) && !EXCEL_TYPES.test(fileName) && !IMAGE_TYPES.test(fileName)) {
    throw new ValidationError("The AI can read CSV, TSV, text, JSON and Excel (.xlsx) files, and use JPG and PNG pictures. Save other files as one of those first.");
  }
  if (typeof input.contentBase64 !== "string" || input.contentBase64 === "") throw new ValidationError("The file is empty.");
  const content = Buffer.from(input.contentBase64, "base64");
  if (content.length === 0) throw new ValidationError("The file is empty.");
  if (content.length > MAX_FILE_BYTES) throw new ValidationError("Files can be up to 10 MB.");
  if (EXCEL_TYPES.test(fileName)) await checkXlsxArchive(content, AI_XLSX_LIMITS);
  // A picture is checked as any attachment is: its type from the name, confirmed by its contents.
  const picture = IMAGE_TYPES.test(fileName) ? checkAttachment(fileName, new Uint8Array(content)) : null;
  if (picture && !IMAGE_CONTENT_TYPES.has(picture.contentType)) throw new ValidationError(`${fileName} isn't a JPG or PNG picture.`);
  const note = optionalString(input.note, "note", { maxLength: 1000 });
  const contentType = picture ? picture.contentType : EXCEL_TYPES.test(fileName) ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/plain";
  const row = await tx.query<Row>(
    `insert into ai_files (file_name, content_type, size_bytes, content, note, uploaded_by_email) values ($1, $2, $3, $4, $5, $6) returning ${COLUMNS}`,
    [fileName, contentType, content.length, content, note, tx.actor.email],
  );
  await writeAuditEvent(tx, { eventType: "ai_file.added", entityType: "ai_file", entityId: row.rows[0].id, details: { fileName, sizeBytes: content.length } });
  return toFile(row.rows[0]);
}

export async function archiveAiFile(tx: OrgTx, idInput: unknown): Promise<void> {
  const id = requireId(idInput, "fileId");
  const result = await tx.query("update ai_files set archived_at = now() where id = $1 and archived_at is null", [id]);
  if (result.rowCount === 0) throw new NotFoundError("File not found.");
  await writeAuditEvent(tx, { eventType: "ai_file.archived", entityType: "ai_file", entityId: id, details: {} });
}

/** A cell as text for CSV: dates as YYYY-MM-DD, formulas as their result. */
function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("richText" in value) return value.richText.map((part) => part.text).join("");
    if ("text" in value) return String(value.text);
    return "";
  }
  return String(value);
}

const csvCell = (text: string) => (/[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** The file's content as text (AIW4): Excel sheets become "## Sheet: name" then CSV. */
export async function aiFileText(tx: OrgTx, idInput: unknown): Promise<{ file: AiFile; text: string }> {
  const id = requireId(idInput, "fileId");
  const row = (await tx.query<Row & { content: Buffer }>(`select ${COLUMNS}, content from ai_files where id = $1 and archived_at is null`, [id])).rows[0];
  if (!row) throw new NotFoundError("File not found.");
  const file = toFile(row);
  if (IMAGE_CONTENT_TYPES.has(file.contentType)) throw new ValidationError(`${file.fileName} is a picture, not words: look at it with read_ai_upload.`);
  return { file, text: await fileText(file.fileName, row.content) };
}

/** A file's words: an Excel workbook (.xlsx, .xlsm) as "## Sheet: name" then CSV, anything else as the text it is. */
export async function fileText(fileName: string, content: Buffer): Promise<string> {
  if (!/\.(xlsx|xlsm)$/i.test(fileName)) return content.toString("utf8");
  // Checked again on reading: files added before the check (and any .xlsm) are refused here if unsafe.
  await checkXlsxArchive(content, AI_XLSX_LIMITS);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(content as unknown as ArrayBuffer);
  const parts: string[] = [];
  workbook.eachSheet((sheet) => {
    parts.push(`## Sheet: ${sheet.name}`);
    sheet.eachRow({ includeEmpty: false }, (sheetRow) => {
      const values = Array.isArray(sheetRow.values) ? sheetRow.values.slice(1) : [];
      parts.push(values.map((value) => csvCell(cellText(value as ExcelJS.CellValue))).join(","));
    });
  });
  return parts.join("\n");
}

/** The most a picture can weigh for the AI to look at it; a bigger one can still be attached by its uploadId. */
export const MAX_LOOK_BYTES = 5_000_000;

/**
 * A picture left for the AI, to look at (AIW20): null when the file isn't a
 * picture, so the caller reads it as words instead.
 */
export async function aiFilePicture(tx: OrgTx, idInput: unknown): Promise<{ file: AiFile; content: Buffer } | null> {
  const id = requireId(idInput, "fileId");
  const row = (await tx.query<Row & { content: Buffer }>(`select ${COLUMNS}, case when content_type in ('image/jpeg', 'image/png') then content end as content from ai_files where id = $1 and archived_at is null`, [id])).rows[0];
  if (!row) throw new NotFoundError("File not found.");
  if (!IMAGE_CONTENT_TYPES.has(row.content_type)) return null;
  const file = toFile(row);
  if (file.sizeBytes > MAX_LOOK_BYTES) {
    throw new ValidationError(`${file.fileName} is ${(file.sizeBytes / 1_000_000).toFixed(1)} MB: pictures over 5 MB can't be looked at here. It can still be attached by its uploadId (${file.id}), or a person can add a smaller copy.`);
  }
  return { file, content: row.content };
}

/** A JPG or PNG left for the AI, to put on an Analytics report or a workshop job (PIC5). */
export async function aiFileImage(tx: OrgTx, idInput: unknown): Promise<{ fileName: string; content: Uint8Array }> {
  const id = requireId(idInput, "uploadId");
  const row = (await tx.query<{ file_name: string; content_type: string; content: Buffer }>("select file_name, content_type, content from ai_files where id = $1 and archived_at is null", [id])).rows[0];
  if (!row) throw new NotFoundError("That file wasn't found in the files left for the AI (list_ai_uploads).");
  if (!IMAGE_CONTENT_TYPES.has(row.content_type)) throw new ValidationError(`${row.file_name} isn't a picture: a report's pictures are JPG or PNG.`);
  return { fileName: row.file_name, content: new Uint8Array(row.content) };
}
