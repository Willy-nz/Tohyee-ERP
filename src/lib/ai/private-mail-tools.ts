import { type AiTool, schema, ToolFileAnswer } from "@/lib/ai/tools";
import { fileText } from "@/lib/ai-workspace/files";
import { pageRange, pdfPages, pdfText } from "@/lib/ai/pdf-parts";
import { isZip, typeByName, zipFile, zipFiles } from "@/lib/ai/zip-parts";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import { ValidationError } from "@/lib/errors";
import type { AiTokenIdentity } from "@/lib/ai/tokens";
import { mailOwnerForKey } from "@/lib/ai/private-mail-keys";
import { myAttachment, readMyThread, searchMyMail } from "@/lib/private-mail/store";
import type { MailPerson } from "@/lib/private-mail/types";
import { addAttachment } from "@/lib/records/extras";

/*
 * The AI's tools for its Owner's private mail (PM17, PM18). Offered only to a key its Owner gave the
 * private-mail scope (src/lib/ai/private-mail-keys.ts); each call goes through
 * the same owner-only access layer as My mail. Each answer says which
 * email it came from, so the AI can cite it.
 */

const MAX_TEXT = 20_000;
/**
 * A PDF or picture bigger than this isn't sent to the AI as the file: an AI app's connection can stall on a large answer
 * (files of 4 MB did), and a bigger PDF is read as its words or a few pages at a time instead.
 */
export const MAX_AI_ATTACHMENT_BYTES = 2_000_000;
const KEEP_PRIVATE = "Never repeat what you find to anyone else. Farm and business records in it (a herd test, a soil test, a supplier's details) go into Tohyee through their own tools, as its Owner chose; nothing else of it does.";

const TEXT_FILE = /\.(csv|tsv|txt|json|xml|xlsx|xlsm)$/i;
const SENT_AS_FILE = new Set(["application/pdf", "image/jpeg", "image/png"]);

function who(person: MailPerson | null): string {
  if (!person) return "(no sender)";
  return person.name ? `${person.name} <${person.email}>` : person.email;
}

function cite(input: { id: string; subject: string | null; from: MailPerson | null; sentAt: string }): string {
  return `Email "${input.subject || "(no subject)"}" from ${who(input.from)}, ${input.sentAt.slice(0, 10)} (My mail message ${input.id})`;
}

export function privateMailTools(identity: Pick<AiTokenIdentity, "tokenId" | "accessLevel">): AiTool[] {
  return [
    {
      name: "search_my_mail",
      title: "Search my mail",
      description:
        "Searches the private copy of your own email (My mail): only you, its Owner, can use this. Whole words; every word must be in the email; from:address and to:address match people. Without a query, the newest emails. Returns up to 50, newest first, each with a citation; pass `before` from the answer for more. " + KEEP_PRIVATE,
      inputSchema: schema({
        query: { type: "string", description: "Words to find, e.g. 'soil test paddock 12' or 'from:results@lab.example'." },
        limit: { type: "integer", minimum: 1, maximum: 50 },
        before: { type: "string", description: "The `more` value from the last answer, for the next page." },
      }),
      level: "read",
      async run(tx, args) {
        const owner = await mailOwnerForKey(tx, identity);
        const found = await searchMyMail(tx, owner, { query: args.query, limit: args.limit, before: args.before });
        return {
          emails: found.hits.map((hit) => ({ messageId: hit.id, sentAt: hit.sentAt, from: who(hit.from), subject: hit.subject, snippet: hit.snippet, attachments: hit.attachmentCount, deletedInMailbox: hit.deletedInMailbox, cite: cite(hit) })),
          more: found.more,
        };
      },
    },
    {
      name: "read_my_mail",
      title: "Read an email from my mail",
      description:
        "Reads one email's conversation from the private copy of your own email (My mail), oldest first, with each email's text, people and attachments (read one with read_my_mail_attachment), and a citation for each. Only you, its Owner, can use this. Say which email you used when you answer. " + KEEP_PRIVATE,
      inputSchema: schema({ messageId: { type: "string", description: "A messageId from search_my_mail." } }, ["messageId"]),
      level: "read",
      async run(tx, args) {
        const owner = await mailOwnerForKey(tx, identity);
        const thread = await readMyThread(tx, owner, args.messageId);
        return {
          mailbox: thread.mailbox,
          emails: thread.messages.map((message) => ({
            messageId: message.id,
            sentAt: message.sentAt,
            from: who(message.from),
            to: message.to.map(who),
            cc: message.cc.map(who),
            subject: message.subject,
            text: message.text.length > MAX_TEXT ? `${message.text.slice(0, MAX_TEXT)}… (cut short)` : message.text,
            attachments: message.attachments.map((file) => ({ attachmentId: file.id, name: file.name, contentType: file.contentType, size: file.size, kept: file.kept })),
            link: message.webLink,
            deletedInMailbox: message.deletedInMailbox,
            cite: cite(message),
          })),
        };
      },
    },
    {
      name: "read_my_mail_attachment",
      title: "Read an attachment from my mail",
      description:
        `Reads one attachment of an email in the private copy of your own email (My mail): a CSV, text or Excel file as text (Excel as "## Sheet: name" then CSV, in parts of ${MAX_TEXT.toLocaleString("en-NZ")} characters: pass offset to read on), a PDF or a JPG or PNG picture as the file itself (up to ${MAX_AI_ATTACHMENT_BYTES / 1_000_000} MB). A PDF of any size can also be read as its words (as: "text", each page under "## Page n", in the same parts with offset), or a few pages at a time as a smaller PDF (pages: "3" or "2-5") for a map, a table or a scan. A zip answers with the names of the files in it: read one by giving its name as \`file\`, with as, pages and offset working on it as on any attachment. Only you, its Owner, can use this. Say which email it came from when you answer. ` + KEEP_PRIVATE,
      inputSchema: schema(
        {
          attachmentId: { type: "string", description: "An attachmentId from read_my_mail." },
          offset: { type: "integer", minimum: 0 },
          as: { type: "string", enum: ["file", "text"], description: 'For a PDF: "text" for its words in parts, "file" (the default) for the PDF itself.' },
          pages: { type: "string", description: 'For a PDF: only these pages, as a smaller PDF, e.g. "3" or "2-5" (at most 10 at a time).' },
          file: { type: "string", description: "For a zip: the name of one file inside it to read, as the zip's list gives it. Left out, the answer lists what's in the zip." },
        },
        ["attachmentId"],
      ),
      level: "read",
      async run(tx, args) {
        const owner = await mailOwnerForKey(tx, identity);
        const attached = await myAttachment(tx, owner, args.attachmentId);
        const inZip = isZip(attached.name, attached.contentType);
        const wantsFile = args.file !== undefined && args.file !== null && args.file !== "";
        if (!inZip && wantsFile) throw new ValidationError(`${attached.name} isn't a zip: leave \`file\` out.`);
        if (inZip && !wantsFile) {
          return { attachment: { attachmentId: String(args.attachmentId), name: attached.name, contentType: attached.contentType, size: attached.content.length }, files: await zipFiles(attached.content), note: "A zip: read one of its files by giving its name as `file`." };
        }
        // A file inside a zip is read just as an attachment is, by its own name and kind.
        const file = inZip ? { name: String(args.file), contentType: typeByName(String(args.file)), content: await zipFile(attached.content, args.file) } : attached;
        const about = { attachmentId: String(args.attachmentId), name: file.name, contentType: file.contentType, size: file.content.length, ...(inZip ? { insideZip: attached.name } : {}) };
        if (TEXT_FILE.test(file.name) || file.contentType.startsWith("text/")) {
          const text = await fileText(file.name, file.content);
          const offset = Math.max(Number(args.offset ?? 0) || 0, 0);
          const part = text.slice(offset, offset + MAX_TEXT);
          const next = offset + part.length;
          return { attachment: about, offset, length: text.length, text: part, nextOffset: next < text.length ? next : null };
        }
        if (!SENT_AS_FILE.has(file.contentType)) throw new ValidationError(`${file.name} is a kind of file that can't be read here (${file.contentType}). CSV, text, Excel, PDF, JPG and PNG can, and a zip of them.`);
        const isPdf = file.contentType === "application/pdf";
        const mb = (bytes: number) => (bytes / 1_000_000).toFixed(1);
        const wantsPages = args.pages !== undefined && args.pages !== null && args.pages !== "";
        if (!isPdf && (args.as === "text" || wantsPages)) throw new ValidationError(`${file.name} is a picture: only a PDF can be read as text or by its pages.`);
        if (isPdf && args.as === "text") {
          if (wantsPages) throw new ValidationError('Give as: "text" or pages, not both.');
          const read = await pdfText(file.content);
          const offset = Math.max(Number(args.offset ?? 0) || 0, 0);
          const part = read.text.slice(offset, offset + MAX_TEXT);
          const next = offset + part.length;
          const noWords = read.text.replace(/## Page \d+/g, "").trim() === "";
          return { attachment: about, pages: read.pages, offset, length: read.text.length, text: part, nextOffset: next < read.text.length ? next : null, ...(noWords ? { note: "No words were found: it may be a scan. Read its pages instead (pages)." } : {}) };
        }
        if (isPdf && wantsPages) {
          const range = pageRange(args.pages);
          const cut = await pdfPages(file.content, range);
          const last = Math.min(range.last, cut.pages);
          if (cut.content.length > MAX_AI_ATTACHMENT_BYTES) throw new ValidationError(`Pages ${range.first}-${last} of ${file.name} come to ${mb(cut.content.length)} MB: files over ${MAX_AI_ATTACHMENT_BYTES / 1_000_000} MB aren't sent. Ask for fewer pages, or read its words (as: "text").`);
          const name = `${file.name.replace(/\.pdf$/i, "")} pages ${range.first}-${last}.pdf`;
          return new ToolFileAnswer({ attachment: about, pages: cut.pages, firstPage: range.first, lastPage: last }, { uri: `tohyee://my-mail/attachments/${about.attachmentId}/${encodeURIComponent(name)}`, fileName: name, contentType: file.contentType, content: cut.content });
        }
        if (file.content.length > MAX_AI_ATTACHMENT_BYTES) {
          throw new ValidationError(`${file.name} is ${mb(file.content.length)} MB: files over ${MAX_AI_ATTACHMENT_BYTES / 1_000_000} MB aren't sent.${isPdf ? ' Read its words (as: "text") or a few pages at a time (pages: "1-3").' : ""}`);
        }
        return new ToolFileAnswer({ attachment: about }, { uri: `tohyee://my-mail/attachments/${about.attachmentId}/${encodeURIComponent(file.name)}`, fileName: file.name, contentType: file.contentType, content: file.content });
      },
    },
    {
      name: "attach_dairy_assessment_report",
      title: "Keep a report from my mail with a dairy assessment",
      description:
        "Keeps a farm dairy assessment's report with the assessment in Tohyee: an attachment of an email in My mail (or one file inside a zipped attachment, by `file`), as a PDF, picture, Word, Excel or CSV file up to 10 MB. Only the file is copied; nothing else of the email is. For the assessor's own reports only, on the assessment they belong to (from list_dairy_assessments). Sending the same idempotencyKey again does nothing. Only you, its Owner, can use this.",
      inputSchema: schema(
        {
          assessmentId: { type: "string", description: "The assessment, from list_dairy_assessments or record_dairy_assessment." },
          attachmentId: { type: "string", description: "An attachmentId from read_my_mail." },
          file: { type: "string", description: "For a zip: the name of the file inside it to keep." },
          idempotencyKey: IDEMPOTENCY,
        },
        ["assessmentId", "attachmentId"],
      ),
      level: "draft",
      async run(tx, args, context) {
        const owner = await mailOwnerForKey(tx, identity);
        const attached = await myAttachment(tx, owner, args.attachmentId);
        const inZip = isZip(attached.name, attached.contentType);
        const wantsFile = args.file !== undefined && args.file !== null && args.file !== "";
        if (inZip && !wantsFile) throw new ValidationError(`${attached.name} is a zip: say which file inside it to keep (\`file\`). read_my_mail_attachment lists them.`);
        if (!inZip && wantsFile) throw new ValidationError(`${attached.name} isn't a zip: leave \`file\` out.`);
        const name = inZip ? String(args.file).split("/").pop()! : attached.name;
        const content = inZip ? await zipFile(attached.content, args.file) : attached.content;
        const saved = await addAttachment(tx, context.role, "dairy-assessment", args.assessmentId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), fileName: name, content: new Uint8Array(content), filedFromPrivateMail: true });
        return { created: saved.created, assessmentId: String(args.assessmentId), file: { id: saved.attachment.id, fileName: saved.attachment.fileName, contentType: saved.attachment.contentType, byteSize: saved.attachment.byteSize } };
      },
    },
  ];
}
