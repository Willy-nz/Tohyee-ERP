import { tool } from "@/lib/ai/document-action-tools";
import { boundedLimit, CURSOR, limitInput, pageByPosition } from "@/lib/ai/limits";
import { type AiTool, DATE, schema, ToolFileAnswer } from "@/lib/ai/tools";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import { ValidationError } from "@/lib/errors";
import { aiFileImage } from "@/lib/ai-workspace/files";
import type { Role } from "@/lib/auth/roles";
import type { OrgTx } from "@/lib/db/org-transaction";
import { publicFetch } from "@/lib/net/public-fetch";
import { addAttachment, getAttachmentContent, getRecordExtras } from "@/lib/records/extras";
import { moveJob, workshopSummary } from "@/lib/workshop/board";
import { BATCH_FINISHES, RATE_BASES, SPLIT_METHODS } from "@/lib/workshop/cost-rules";
import { getCostSplit, listCostLines, listCostSplits, removeCostSplit, splitBillLine, workInProgress } from "@/lib/workshop/costs";
import { draftBatchNote, getBatch, listBatches, receiveBatch, removeBatch, sendBatch, stillToPay, updateBatch } from "@/lib/workshop/batches";
import { listRates, removeRate, setRate } from "@/lib/workshop/rates";
import { addJob, getJob, linkJobToOrder, listJobProducts, listJobs, recordJobStage, removeJob, setJobProductKind, undoJobStage, updateJob, listStatusTags, setStatusTag, updateJobSettings } from "@/lib/workshop/jobs";
import { BATCH_KINDS, JOB_KINDS, PRODUCT_KINDS, RECORDED_STAGES, STAGE_WORDS, WEIGHT_SOURCES, STAGES, STATUS_TAG_STAGES, JOB_PURPOSES } from "@/lib/workshop/rules";

/*
 * Workshop for a person's own AI (WK1-WK16): made-to-order jobs and their
 * casting and plating batches. Reading, adding and recording are at "Make
 * drafts": they change no figure in the books. Undoing a stage and removing
 * a job or batch are at "Full access" and show what they act on first.
 * Putting a bill line's cost on jobs (WKC1-WKC12) can post a journal, so
 * it's at "Post"; taking it off is at "Full access".
 */

const JOB_ID = { type: "string", description: "The job, from list_workshop_jobs." } as const;
const BATCH_ID = { type: "string", description: "The batch, from list_workshop_batches." } as const;
const JOB_IDS = { type: "array", minItems: 1, maxItems: 200, items: { type: "string" }, description: "Job ids, from list_workshop_jobs, in the order they should be listed." } as const;
const MAX_PHOTO_BYTES = 5_000_000;

/** One picture onto one job (WKB12): from a file left for the AI, a public address, or the bytes themselves. */
async function attachJobPhoto(tx: OrgTx, context: { role: Role; source: string }, args: Record<string, unknown>, key: string) {
  const job = await getJob(tx, args.jobId);
  const given = [args.uploadId, args.url, args.contentBase64].filter((value) => value !== undefined && value !== null && value !== "").length;
  if (given !== 1) throw new ValidationError("Give one of uploadId, url, or fileName with contentBase64. Nothing was attached.");
  let file: { fileName: unknown; content: Uint8Array };
  if (args.uploadId != null && args.uploadId !== "") {
    file = await aiFileImage(tx, args.uploadId);
  } else if (args.url != null && args.url !== "") {
    file = await pictureAt(args.url, args.fileName);
  } else {
    const text = typeof args.contentBase64 === "string" ? args.contentBase64.replace(/\s/g, "") : "";
    if (text === "" || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw new ValidationError("contentBase64 must be the file's bytes, base64 encoded. Nothing was attached.");
    file = { fileName: args.fileName, content: new Uint8Array(Buffer.from(text, "base64")) };
  }
  const result = await addAttachment(tx, context.role, "workshop-job", job.id, { source: context.source, idempotencyKey: key, fileName: file.fileName, content: file.content });
  if (args.forNote === true && result.attachment.contentType.startsWith("image/")) await updateJob(tx, job.id, { notePhotoId: result.attachment.id });
  return {
    attached: result.created,
    job: { jobId: job.id, orderName: job.orderName, description: job.description },
    file: { fileId: result.attachment.id, fileName: result.attachment.fileName, contentType: result.attachment.contentType, byteSize: result.attachment.byteSize },
    forNote: args.forNote === true,
  };
}

const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/** A JPG or PNG at a public https address (never this server or its network), at most 10 MB. */
async function pictureAt(urlInput: unknown, nameInput: unknown): Promise<{ fileName: string; content: Uint8Array }> {
  if (typeof urlInput !== "string" || !/^https:\/\//i.test(urlInput.trim())) throw new ValidationError("url must be an https:// address.");
  let response: Response;
  try {
    response = await publicFetch(urlInput.trim(), { maxBytes: PHOTO_MAX_BYTES, signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    throw new ValidationError(`Couldn't fetch the picture: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw new ValidationError(`Couldn't fetch the picture: the address answered ${response.status}.`);
  const content = new Uint8Array(await response.arrayBuffer());
  const png = content.length > 8 && content[0] === 0x89 && content[1] === 0x50 && content[2] === 0x4e && content[3] === 0x47;
  const jpg = content.length > 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff;
  if (!png && !jpg) throw new ValidationError("That address isn't a JPG or PNG picture.");
  const extension = png ? ".png" : ".jpg";
  const named = typeof nameInput === "string" && nameInput.trim() !== "" ? nameInput.trim() : (new URL(urlInput.trim()).pathname.split("/").pop() ?? "").replace(/[^A-Za-z0-9._ -]/g, "") || "photo";
  return { fileName: /\.(jpe?g|png)$/i.test(named) ? named : `${named.replace(/\.[A-Za-z0-9]+$/, "")}${extension}`, content };
}

export const WORKSHOP_READ_TOOLS: AiTool[] = [
  {
    name: "list_workshop_jobs",
    title: "List workshop jobs",
    description:
      "Made-to-order jobs, the ones waiting longest first: the order, customer, what's being made, its metal, the stage it has reached and when, what it's waiting on (waitingOn: the next stage), how many days it's been there, whether it's late against its promised day, and whether its last casting or plating has to be redone. state: open (default), done, cancelled or all. search looks in the order number, customer and description. Stages worked out from the shop, the books and the batches say \"worked_out\"; ones a person recorded say \"recorded\".",
    level: "read",
    inputSchema: schema({ state: { type: "string", enum: ["open", "done", "cancelled", "all"] }, search: { type: "string", maxLength: 100 }, includeRemoved: { type: "boolean" }, limit: limitInput(100, 500), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listJobs(tx, { state: args.state, search: args.search, includeRemoved: args.includeRemoved }), args.cursor, boundedLimit(args.limit, 100, 500));
      return { jobs: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "get_workshop_job",
    title: "Get a workshop job",
    description: "One job with every stage and its day, what's been recorded on it and by whom, the batches it's been in (with its weight), the kit job it uses, what it has cost so far (costs, costTotal, and how much of that is still in work in progress), and its photos and files (read one with get_workshop_job_photo).",
    level: "read",
    inputSchema: schema({ jobId: JOB_ID }, ["jobId"]),
    run: async (tx, args, context) => {
      const job = await getJob(tx, args.jobId);
      const extras = await getRecordExtras(tx, context.role, "workshop-job", job.id);
      return { ...job, files: extras.attachments.map((file) => ({ fileId: file.id, fileName: file.fileName, contentType: file.contentType, byteSize: file.byteSize, addedAt: file.createdAt, addedBy: file.createdByEmail })), notes: extras.notes.map((note) => ({ body: note.body, by: note.createdByEmail, at: note.createdAt })) };
    },
  },
  {
    name: "get_workshop_job_photo",
    title: "Look at a workshop job's photo",
    description: "One photo or file on a job, as the file itself (a JPG or PNG picture, or a PDF, up to 5 MB), so you can look at it: the impression, the casting, a weight on the scales, the finished piece. fileId is from get_workshop_job.",
    level: "read",
    inputSchema: schema({ jobId: JOB_ID, fileId: { type: "string" } }, ["jobId", "fileId"]),
    run: async (tx, args) => {
      const file = await getAttachmentContent(tx, "workshop-job", args.jobId, args.fileId);
      if (!["image/jpeg", "image/png", "application/pdf"].includes(file.contentType)) throw new ValidationError(`${file.fileName} can't be looked at here (${file.contentType}): JPG, PNG and PDF can.`);
      if (file.content.length > MAX_PHOTO_BYTES) throw new ValidationError(`${file.fileName} is ${(file.content.length / 1_000_000).toFixed(1)} MB: files over 5 MB can't be looked at here.`);
      return new ToolFileAnswer(
        { job: String(args.jobId), file: { fileId: String(args.fileId), fileName: file.fileName, contentType: file.contentType, size: file.content.length } },
        { uri: `tohyee://workshop/jobs/${String(args.jobId)}/files/${String(args.fileId)}/${encodeURIComponent(file.fileName)}`, fileName: file.fileName, contentType: file.contentType, content: file.content },
      );
    },
  },
  {
    name: "add_workshop_job_photo",
    title: "Put a photo on a workshop job",
    description:
      "Attaches a photo or file to a job (the wax, the impression, the casting, a weight on the scales, the finished piece), where the job's panel and its card on the board show it. From one of: a picture a person left for the AI in Tohyee (uploadId, from list_ai_uploads: a JPG or PNG; look at it first with read_ai_upload), a picture at a public https address (url: a JPG or PNG, at most 10 MB), or the file itself (fileName ending .jpg, .png, .heic or .pdf, with contentBase64: its bytes, base64 encoded, at most 10 MB; make a big photo smaller first). forNote: true makes it the picture that prints on the job's casting note. Only on a job you're sure it belongs to: by the order number or name in the picture, or the person's word. It records no stage. The same idempotencyKey never attaches it twice. For several at once: add_workshop_job_photos.",
    level: "draft",
    inputSchema: schema(
      {
        jobId: JOB_ID,
        uploadId: { type: "string", description: "A JPG or PNG left for the AI (list_ai_uploads)." },
        url: { type: "string", maxLength: 2000, description: "A public https address of a JPG or PNG." },
        fileName: { type: "string", maxLength: 200, description: "With contentBase64: the file's name, ending .jpg, .png, .heic or .pdf. With url: a name to give it (optional)." },
        contentBase64: { type: "string", description: "The file's bytes, base64 encoded." },
        forNote: { type: "boolean", description: "Make it the picture that prints on the casting note." },
        idempotencyKey: IDEMPOTENCY,
      },
      ["jobId"],
    ),
    run: async (tx, args, context) => attachJobPhoto(tx, context, args, idempotencyKey(args.idempotencyKey)),
  },
  {
    name: "add_workshop_job_photos",
    title: "Put photos on several workshop jobs",
    description:
      "Attaches up to 20 pictures in one go, each to its job: photos: [{ jobId, uploadId or url, fileName (optional, with url), forNote }]. uploadId is a picture a person left for the AI in Tohyee (list_ai_uploads; look at each with read_ai_upload to see whose it is); url is a public https address of a JPG or PNG. Each one is done or refused by itself: the answer says which, with why. Only on jobs you're sure of. The same idempotencyKey never attaches any of them twice.",
    level: "draft",
    inputSchema: schema(
      {
        photos: {
          type: "array",
          minItems: 1,
          maxItems: 20,
          items: { type: "object", properties: { jobId: JOB_ID, uploadId: { type: "string" }, url: { type: "string", maxLength: 2000 }, fileName: { type: "string", maxLength: 200 }, forNote: { type: "boolean" } }, required: ["jobId"], additionalProperties: false },
        },
        idempotencyKey: IDEMPOTENCY,
      },
      ["photos"],
    ),
    run: async (tx, args, context) => {
      const key = idempotencyKey(args.idempotencyKey);
      const results: Array<Record<string, unknown>> = [];
      for (const [index, raw] of (Array.isArray(args.photos) ? args.photos : []).slice(0, 20).entries()) {
        const photo = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
        try {
          // Each is its own piece of work, so one bad picture doesn't undo the others.
          await tx.query("savepoint workshop_photo");
          results.push({ ...(await attachJobPhoto(tx, context, photo, `${key}:${index + 1}`.slice(0, 120))), ok: true });
          await tx.query("release savepoint workshop_photo");
        } catch (error) {
          await tx.query("rollback to savepoint workshop_photo");
          results.push({ ok: false, jobId: photo.jobId ?? null, why: error instanceof Error ? error.message : String(error) });
        }
      }
      return { attached: results.filter((entry) => entry.ok && entry.attached).length, refused: results.filter((entry) => !entry.ok).length, photos: results };
    },
  },
  {
    name: "list_workshop_products",
    title: "List how products become workshop jobs",
    description: "Each product on the shop's order lines, whether its lines are pieces to make, kits or not jobs, and whether a person chose that or it's taken from the name.",
    level: "read",
    inputSchema: schema({ limit: limitInput(200, 500), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listJobProducts(tx), args.cursor, boundedLimit(args.limit, 200, 500));
      return { products: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "list_workshop_batches",
    title: "List casting and plating batches",
    description: "Batches of pieces sent away to be cast or plated, the latest first: the day sent, who to, how many pieces and how many are back. away: true keeps only batches with pieces still out.",
    level: "read",
    inputSchema: schema({ kind: { type: "string", enum: [...BATCH_KINDS] }, away: { type: "boolean" }, includeRemoved: { type: "boolean" }, limit: limitInput(50, 300), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listBatches(tx, { kind: args.kind, away: args.away, includeRemoved: args.includeRemoved }), args.cursor, boundedLimit(args.limit, 50, 300));
      return { batches: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "get_workshop_batch",
    title: "Get a casting or plating batch",
    description: "One batch with the note that went with it and each piece: whether it's back, right or to be redone, and its weight and where the weight came from.",
    level: "read",
    inputSchema: schema({ batchId: BATCH_ID }, ["batchId"]),
    run: async (tx, args) => getBatch(tx, args.batchId),
  },
  {
    name: "draft_workshop_batch_note",
    title: "Draft the note for a casting or plating batch",
    description: "The note to go with a batch of these jobs: the organisation's own standing note, then each piece numbered with its order, what it is, its metal and how many. Also says which of them can't go yet and why. Saves nothing.",
    level: "read",
    inputSchema: schema({ kind: { type: "string", enum: [...BATCH_KINDS] }, jobIds: JOB_IDS }, ["kind", "jobIds"]),
    run: async (tx, args) => draftBatchNote(tx, { kind: args.kind, jobIds: args.jobIds }),
  },
  {
    name: "workshop_summary",
    title: "Workshop at a glance",
    description:
      "The Workshop dashboard's figures, counted from the jobs and batches: open jobs, late against a promised day, due today, finished in the last 7 days, to redo, waiting on the customer (a kit out with no impression back), away at the caster or plater, open jobs by the stage each is waiting on, jobs finished in each of the last 12 weeks, what needs a look and why (attention), batches with pieces still away, and work in progress when costing is set up.",
    level: "read",
    inputSchema: schema({}),
    run: async (tx) => workshopSummary(tx),
  },
  {
    name: "list_workshop_status_tags",
    title: "List what the shop's order tags mean",
    description: "The tags on the shop's orders that have jobs, and the stage each one means (or that it isn't a status), with whether a person chose that or it's taken from the tag's words. An order's jobs move on to the furthest stage its tags say, each time the shop is read.",
    level: "read",
    inputSchema: schema({ limit: limitInput(200, 500), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listStatusTags(tx), args.cursor, boundedLimit(args.limit, 200, 500));
      return { tags: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "list_workshop_cost_lines",
    title: "List bill lines not on a workshop job yet",
    description:
      "Approved bill lines coded to the work in progress account that haven't been put on a job yet, the oldest first: the supplier, its invoice number and date, the line and its amount before GST. These are what split_workshop_bill_line takes. Refused while costing isn't set up (an admin chooses the two accounts under Workshop, Set-up).",
    level: "read",
    inputSchema: schema({ limit: limitInput(100, 500), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listCostLines(tx), args.cursor, boundedLimit(args.limit, 100, 500));
      return { lines: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "list_workshop_cost_splits",
    title: "List bill lines put on workshop jobs",
    description: "Bill lines whose cost has been put on jobs, the latest first: how each was split (by weight within a metal, evenly per piece, or all to one job) and each job's share, with the day a share moved to cost of sales if it has.",
    level: "read",
    inputSchema: schema({ includeRemoved: { type: "boolean" }, limit: limitInput(50, 300), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listCostSplits(tx, { includeRemoved: args.includeRemoved }), args.cursor, boundedLimit(args.limit, 50, 300));
      return { splits: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "workshop_work_in_progress",
    title: "Workshop work in progress",
    description:
      "Work in progress as at a day (today when not given), for month end: each unsent job with the cost on it, their total (onJobs), what's coded to the account but not on a job yet (notOnJobs), the account's balance in the ledger (ledgerBalance), and the difference between the ledger and those two, which is nil when it all ties up. For a past day it's worked out from what's on jobs now.",
    level: "read",
    inputSchema: schema({ asAt: DATE }),
    run: async (tx, args) => workInProgress(tx, { asAt: args.asAt }),
  },
];

export const WORKSHOP_WRITE_TOOLS: AiTool[] = [
  {
    name: "add_workshop_job",
    title: "Add a workshop job",
    description: "Adds a job by hand, for an order taken outside the shop (jobs for shop orders are made on their own). Name its invoice (invoiceId) so \"invoiced\" and \"paid\" can be worked out. Sending the same idempotencyKey again does nothing. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema(
      {
        kind: { type: "string", enum: [...JOB_KINDS], description: "piece (default) or kit." },
        description: { type: "string", maxLength: 500, description: "What's being made, e.g. Sterling silver paw print necklace, 45cm." },
        contactId: { type: "string", description: "The customer, from list_contacts." },
        invoiceId: { type: "string", description: "The invoice it's for, from list_invoices." },
        quantity: { type: "string", description: "How many; 1 when left out." },
        metal: { type: "string", maxLength: 60 },
        plated: { type: "boolean", description: "Whether it goes for plating after polishing." },
        kitJobId: { type: "string", description: "The kit job whose kit and impression this piece uses." },
        promisedOn: DATE,
        note: { type: "string", maxLength: 1000 },
        purpose: { type: "string", enum: [...JOB_PURPOSES], description: "For a job that isn't an order: competition (a prize or giveaway), personal (family or the owner's own), remake (a remake or a piece under credit), sample (a sample or stock), other. It's on batches, notes and costs, and was never a sale." },
        idempotencyKey: IDEMPOTENCY,
      },
      ["description"],
    ),
    run: async (tx, args, context) =>
      addJob(tx, {
        kind: args.kind,
        description: args.description,
        contactId: args.contactId,
        invoiceId: args.invoiceId,
        quantity: args.quantity,
        metal: args.metal,
        plated: args.plated,
        kitJobId: args.kitJobId,
        promisedOn: args.promisedOn,
        note: args.note,
        purpose: args.purpose,
        source: "ai",
        operationKey: `ai:${context.source}:${idempotencyKey(args.idempotencyKey)}`,
      }),
  },
  {
    name: "link_workshop_job_to_order",
    title: "Tie a hand-added job to its shop order",
    description:
      "Ties a job added by hand to the shop order line it was really for (orderName: its number in the shop), so its invoice, payment, status tags and shipment are worked out like any order's job, with everything recorded on it kept. With lineExternalId left out it takes the order's one free line of its kind; when there's more than one the answer lists the lines to choose from. A job the sync has since made for that line, with nothing on it, is removed in this one's favour. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ jobId: JOB_ID, orderName: { type: "string", maxLength: 100, description: "The order's number in the shop." }, lineExternalId: { type: "string", maxLength: 100, description: "The order line, when the order has more than one this job could be." } }, ["jobId", "orderName"]),
    run: async (tx, args) => ({ job: await linkJobToOrder(tx, args.jobId, { orderName: args.orderName, lineExternalId: args.lineExternalId }) }),
  },
  {
    name: "change_workshop_job",
    title: "Change a workshop job",
    description: "Changes a job: its metal, whether it's plated, the kit job it uses (kitJobId; null to unlink), the day it's promised by, its note, whether it's a rush, what a job with no order is for (purpose), and what its batch's printed note says about it: sides, features, finishNote, the stones, stamps and engravings charged on top, and which picture prints (notePhotoId). Only what you give changes. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ jobId: JOB_ID, metal: { type: ["string", "null"], maxLength: 60 }, plated: { type: "boolean" }, rush: { type: "boolean", description: "Mark it a rush: it sorts first. A rush that comes from the order's tag is changed in the shop." }, purpose: { type: ["string", "null"], enum: [...JOB_PURPOSES, null], description: "What a job with no order is for; null to clear." }, sides: { type: ["string", "null"], enum: ["single", "double", null], description: "For the casting note: an impression on one side or both." }, features: { type: ["string", "null"], maxLength: 500, description: "For the casting note: what tells this wax from the others." }, finishNote: { type: ["string", "null"], maxLength: 500, description: "For the casting note: what's to be done to it (stones, stamps, sizes)." }, stones: { type: "integer", minimum: 0, maximum: 99, description: "Stones to be set in it: a usual rate charged a stone counts these." }, stamps: { type: "integer", minimum: 0, maximum: 99, description: "Stamps on it." }, engravings: { type: "integer", minimum: 0, maximum: 99, description: "Engravings on it." }, notePhotoId: { type: ["string", "null"], description: "Which of the job's pictures prints on the casting note (a fileId from get_workshop_job); null for the one named wax, else the newest." }, kitJobId: { type: ["string", "null"] }, promisedOn: { type: ["string", "null"], description: "YYYY-MM-DD, or null to clear." }, note: { type: ["string", "null"], maxLength: 1000 } }, ["jobId"]),
    run: async (tx, args) => ({ job: await updateJob(tx, args.jobId, { metal: args.metal, plated: args.plated, kitJobId: args.kitJobId, promisedOn: args.promisedOn, note: args.note, rush: args.rush, purpose: args.purpose, sides: args.sides, features: args.features, finishNote: args.finishNote, stones: args.stones, stamps: args.stamps, engravings: args.engravings, notePhotoId: args.notePhotoId }) }),
  },
  {
    name: "record_workshop_stage",
    title: "Record a workshop stage",
    description: `Records a stage only a person can know, on their word: ${RECORDED_STAGES.map((stage) => `${stage} (${STAGE_WORDS[stage]})`).join(", ")}. kit_sent and sent_to_client are for when the shop hasn't marked it sent or has the wrong day; otherwise they're worked out. An impression for a piece that uses a kit is recorded on its kit, so every piece using it follows. On a day (today when not given). Casting and plating stages come from batches, not from here. Bookkeepers and up.`,
    level: "draft",
    inputSchema: schema({ jobId: JOB_ID, stage: { type: "string", enum: [...RECORDED_STAGES] }, on: DATE, dateUnknown: { type: "boolean", description: "true when it happened but nobody knows the day: it's shown as \"date unknown\", never later than the stage after it. Don't give today's date as if it were the day." }, note: { type: "string", maxLength: 500 } }, ["jobId", "stage"]),
    run: async (tx, args) => ({ job: await recordJobStage(tx, args.jobId, { stage: args.stage, on: args.on, dateUnknown: args.dateUnknown, note: args.note, source: "ai" }) }),
  },
  {
    name: "set_workshop_product_kind",
    title: "Say how a product becomes workshop jobs",
    description: "Says whether a product's order lines are pieces to make, kits or not jobs (a chain, an add-on, postage), from now on. Its open jobs follow: \"not_a_job\" removes them. productKey is from list_workshop_products. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ productKey: { type: "string", maxLength: 300 }, kind: { type: "string", enum: [...PRODUCT_KINDS] } }, ["productKey", "kind"]),
    run: async (tx, args) => setJobProductKind(tx, { productKey: args.productKey, kind: args.kind }),
  },
  {
    name: "send_workshop_batch",
    title: "Send a casting or plating batch",
    description: "Records pieces sent away together: a casting batch for pieces whose impression is back, a plating batch for plated pieces back from casting. A piece being made again (a recast or a replate) goes in with remakes: [{ jobId, reason }]: its last go is marked to redo with the reason, whether it's still away, came back or was even sent to the client, and the job starts again from this batch with its history kept. The note is the drafted one (draft_workshop_batch_note) unless you give another. Check with the person which pieces are going before saving. Sending the same idempotencyKey again does nothing. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ kind: { type: "string", enum: [...BATCH_KINDS] }, jobIds: JOB_IDS, sentOn: DATE, contactId: { type: "string", description: "Who it went to, from list_contacts." }, note: { type: "string", maxLength: 4000 }, etaOn: { type: "string", format: "date", description: "The day the caster or plater says it'll be back." }, finish: { type: "string", enum: [...BATCH_FINISHES], description: "A casting batch: hand_finish or cast_only." }, greeting: { type: "string", maxLength: 1000, description: "The person's own line at the top of the note." }, mixups: { type: "string", maxLength: 2000, description: "Pieces easily mistaken for each other, for the note." }, remakes: { type: "array", maxItems: 200, description: "The jobs in jobIds that are being made again, each with why.", items: { type: "object", properties: { jobId: JOB_ID, reason: { type: "string", maxLength: 500 } }, required: ["jobId", "reason"], additionalProperties: false } }, idempotencyKey: IDEMPOTENCY }, ["kind", "jobIds"]),
    run: async (tx, args, context) => sendBatch(tx, { kind: args.kind, jobIds: args.jobIds, sentOn: args.sentOn, contactId: args.contactId, note: args.note, remakes: args.remakes, etaOn: args.etaOn, finish: args.finish, greeting: args.greeting, mixups: args.mixups, source: "ai", operationKey: `ai:${context.source}:${idempotencyKey(args.idempotencyKey)}` }),
  },
  {
    name: "receive_workshop_batch",
    title: "Record pieces back from casting or plating",
    description: "Records pieces coming back from a batch: each \"back\" (right) or \"redo\" (it has to go again, with a note saying why), on a day, with its weight in grams when known. weightSource says where the weight came from: typed, asked (the person told you) or photo (you read it from a photo, e.g. the caster's weight sheet or the piece on the scales: say so, so it can be checked). Pieces you don't name stay away. To add or correct a weight later, name the piece with its weight and no outcome. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema(
      {
        batchId: BATCH_ID,
        receivedOn: DATE,
        items: {
          type: "array",
          minItems: 1,
          maxItems: 200,
          items: {
            type: "object",
            properties: {
              jobId: { type: "string" },
              outcome: { type: "string", enum: ["back", "redo"] },
              note: { type: "string", maxLength: 500 },
              weightGrams: { type: "string", description: "Grams, e.g. \"4.82\"." },
              weightSource: { type: "string", enum: [...WEIGHT_SOURCES] },
            },
            required: ["jobId"],
          },
        },
      },
      ["batchId", "items"],
    ),
    run: async (tx, args) => receiveBatch(tx, args.batchId, { receivedOn: args.receivedOn, items: args.items }),
  },
  {
    name: "move_workshop_job",
    title: "Move a workshop job to a stage",
    description:
      "Moves a job to a stage, as dragging its card on the board does. Forward: kit_sent, impression_received, polished or sent_to_client is recorded today; sent_to_casting or sent_to_plating puts the piece in today's batch (pieces moved on the same day travel together); casting_received or plating_received records it back, right, today (a weight or a redo is recorded with receive_workshop_batch). Back: the stages a person recorded after it are undone; a stage that comes from the invoice, the shop or a batch can't be moved away and the answer says where to change it. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ jobId: JOB_ID, stage: { type: "string", enum: [...STAGES] } }, ["jobId", "stage"]),
    run: async (tx, args) => ({ job: await moveJob(tx, args.jobId, { stage: args.stage, source: "ai" }) }),
  },
  {
    name: "set_workshop_status_tag",
    title: "Say what a shop's order tag means",
    description: "Says which stage a tag on the shop's orders means (kit_sent, impression_received, polished, sent_to_client), \"rush\" for a tag that marks the order's jobs to be done first while it's on, or \"none\" for a tag that isn't a status, from now on. The jobs follow at once: each moves on to the furthest stage its order's tags say. tag is from list_workshop_status_tags. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ tag: { type: "string", maxLength: 255 }, stage: { type: "string", enum: [...STATUS_TAG_STAGES] } }, ["tag", "stage"]),
    run: async (tx, args) => setStatusTag(tx, { tag: args.tag, stage: args.stage }),
  },
  {
    name: "set_workshop_turnaround",
    title: "Set a workshop's usual turnaround",
    description:
      "Sets the turnaround customers are told, which gives each job its due day (a day promised on a job is used instead): pieceWeeks, weeks to make a piece from the day its impression arrives; platedExtraWeeks, weeks more for a plated piece; kitWorkingDays, working days (Monday to Friday) to send a kit from its order. null clears one; one left out is unchanged. Only when the person has asked for it and said the numbers, or where they're published. Admins and owners.",
    level: "full",
    inputSchema: schema({ pieceWeeks: { type: ["integer", "null"], minimum: 1, maximum: 52 }, platedExtraWeeks: { type: ["integer", "null"], minimum: 0, maximum: 52 }, kitWorkingDays: { type: ["integer", "null"], minimum: 1, maximum: 30 } }, []),
    run: async (tx, args) => ({ turnaround: (await updateJobSettings(tx, { pieceWeeks: args.pieceWeeks, platedExtraWeeks: args.platedExtraWeeks, kitWorkingDays: args.kitWorkingDays })).turnaround }),
  },
  {
    name: "change_workshop_batch",
    title: "Change a batch's note details",
    description: "Changes what's on a batch's printed note and when it's due back: etaOn (the day the caster or plater says; null to clear), finish (hand_finish or cast_only, casting only), greeting (the person's own line at the top), mixups (pieces to watch), note (the note's text), contactId (who it went to), settledNote (why nothing more is owed on it though no bill is split across it, e.g. paid by card on the day; it then leaves what's still to pay; null to clear; only on the person's word). Only what you give changes. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema(
      { batchId: BATCH_ID, etaOn: { type: ["string", "null"], description: "YYYY-MM-DD, or null to clear." }, finish: { type: ["string", "null"], enum: [...BATCH_FINISHES, null] }, greeting: { type: ["string", "null"], maxLength: 1000 }, mixups: { type: ["string", "null"], maxLength: 2000 }, note: { type: ["string", "null"], maxLength: 4000 }, contactId: { type: ["string", "null"] }, settledNote: { type: ["string", "null"], maxLength: 500 } },
      ["batchId"],
    ),
    run: async (tx, args) => updateBatch(tx, args.batchId, { etaOn: args.etaOn, finish: args.finish, greeting: args.greeting, mixups: args.mixups, note: args.note, contactId: args.contactId, settledNote: args.settledNote }),
  },
  {
    name: "list_workshop_rates",
    title: "List the usual casting and plating rates",
    description: "What a caster or plater usually charges, before GST: each rate's label, the kind of batch, the finish and metal it's for (null: any), whether it's charged a piece, a gram or a batch, and the amount. A batch's estimate (get_workshop_batch: money.estimate) is worked out from these until its bill arrives.",
    level: "read",
    inputSchema: schema({ limit: limitInput(200, 500), cursor: CURSOR }, []),
    run: async (tx, args) => {
      const page = pageByPosition(await listRates(tx), args.cursor, boundedLimit(args.limit, 200, 500));
      return { rates: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "set_workshop_rate",
    title: "Set a usual casting or plating rate",
    description: "Adds a usual rate, or changes one (rateId): label (what it's for, e.g. Sterling cast only), batchKind, finish and metal it applies to (leave out for any; metal as the jobs have it), basis (piece, gram or batch) and amount in dollars before GST. Only from what the person has said the caster or plater charges. Admins.",
    level: "full",
    inputSchema: schema(
      { rateId: { type: "string" }, label: { type: "string", maxLength: 100 }, batchKind: { type: "string", enum: [...BATCH_KINDS] }, finish: { type: ["string", "null"], enum: [...BATCH_FINISHES, null] }, metal: { type: ["string", "null"], maxLength: 60 }, basis: { type: "string", enum: [...RATE_BASES] }, amount: { type: "string", description: "Dollars before GST, e.g. 15.50." } },
      ["label", "batchKind", "basis", "amount"],
    ),
    run: async (tx, args) => ({ rate: await setRate(tx, { rateId: args.rateId, label: args.label, batchKind: args.batchKind, finish: args.finish, metal: args.metal, basis: args.basis, amount: args.amount }) }),
  },
  tool({
    name: "remove_workshop_rate",
    title: "Take a usual rate off",
    description: "Takes a usual casting or plating rate off (rateId from list_workshop_rates). Estimates stop using it; nothing in the books changes. Admins.",
    level: "full",
    input: { rateId: { type: "string" } },
    required: ["rateId"],
    shows: async (tx, args) => {
      const rate = (await listRates(tx)).find((entry) => entry.id === String(args.rateId));
      if (!rate) throw new ValidationError("That rate isn't there.");
      return { id: rate.id, status: "active", reference: rate.label, contactName: null };
    },
    act: async (tx, args) => removeRate(tx, args.rateId),
  }),
  {
    name: "workshop_still_to_pay",
    title: "What's still to pay casters and platers",
    description: "What's owed on approved bills split across batches, and the estimate (from the usual rates) for batches no bill has been split across yet: totals, by supplier, the estimate by rate, and notes on batches the estimate can't cover.",
    level: "read",
    inputSchema: schema({}, []),
    run: async (tx) => stillToPay(tx),
  },
  {
    name: "split_workshop_bill_line",
    title: "Put a bill line's cost on workshop jobs",
    description:
      "Puts one bill line's cost (before GST) on jobs. method \"weight\": across the pieces of one metal in a batch, in proportion to their weights in grams (give batchId and metal; every piece of that metal needs a weight first): for the metal itself. method \"even\": evenly per piece across a batch (give batchId): for freight, set-up and other flat charges, and per-piece fees charged the same for each. method \"job\": all to one job (give jobId). The line comes from list_workshop_cost_lines. A share for a job already sent goes straight to cost of sales, which posts a journal. Say what you're about to split and how before saving. Sending the same idempotencyKey again does nothing. Bookkeepers and up.",
    level: "post",
    inputSchema: schema(
      { billLineId: { type: "string", description: "From list_workshop_cost_lines." }, method: { type: "string", enum: [...SPLIT_METHODS] }, batchId: BATCH_ID, jobId: JOB_ID, metal: { type: "string", maxLength: 60, description: "For \"weight\": the metal as the jobs have it, e.g. Sterling silver." }, idempotencyKey: IDEMPOTENCY },
      ["billLineId", "method"],
    ),
    run: async (tx, args, context) =>
      splitBillLine(tx, { billLineId: args.billLineId, method: args.method, batchId: args.batchId, jobId: args.jobId, metal: args.metal, source: "ai", operationKey: `ai:${context.source}:${idempotencyKey(args.idempotencyKey)}` }),
  },
  tool({
    name: "remove_workshop_cost_split",
    title: "Take a bill line's cost off workshop jobs",
    description: "Takes a bill line's cost off its jobs: kept, marked removed with the reason. Shares already in cost of sales are moved back to work in progress by a journal, so the line can be put somewhere else.",
    level: "full",
    input: { splitId: { type: "string", description: "From list_workshop_cost_splits." }, reason: { type: "string", maxLength: 500 } },
    required: ["splitId", "reason"],
    shows: async (tx, args) => {
      const split = await getCostSplit(tx, args.splitId);
      return { id: split.id, status: split.status, billDate: split.billDate, reference: `${split.supplierInvoiceNumber}: ${split.description}, ${split.amount} across ${split.shares.length} job${split.shares.length === 1 ? "" : "s"}`, contactName: split.contactName };
    },
    act: async (tx, args) => ({ split: await removeCostSplit(tx, args.splitId, { reason: args.reason }) }),
  }),
  tool({
    name: "undo_workshop_stage",
    title: "Undo a recorded workshop stage",
    description: "Undoes a stage recorded by mistake: it's kept, marked undone, and the job goes back to where it's worked out to be.",
    level: "full",
    input: { jobId: JOB_ID, stage: { type: "string", enum: [...RECORDED_STAGES] } },
    required: ["jobId", "stage"],
    shows: async (tx, args) => {
      const job = await getJob(tx, args.jobId);
      return { id: job.id, status: job.waitingOn ? `waiting on ${STAGE_WORDS[job.waitingOn]}` : "done", reference: job.orderName ?? job.description, contactName: job.contactName };
    },
    act: async (tx, args) => ({ job: await undoJobStage(tx, args.jobId, { stage: args.stage }) }),
  }),
  tool({
    name: "remove_workshop_job",
    title: "Remove a workshop job",
    description: "Removes a job that shouldn't be there: it's kept, marked removed with the reason. For a whole product that's never a job, use set_workshop_product_kind.",
    level: "full",
    input: { jobId: JOB_ID, reason: { type: "string", maxLength: 500 } },
    required: ["jobId", "reason"],
    shows: async (tx, args) => {
      const job = await getJob(tx, args.jobId);
      return { id: job.id, status: job.status, reference: job.orderName ?? job.description, contactName: job.contactName };
    },
    act: async (tx, args) => ({ job: await removeJob(tx, args.jobId, { reason: args.reason }) }),
  }),
  tool({
    name: "remove_workshop_batch",
    title: "Remove a casting or plating batch",
    description: "Removes a batch saved wrongly, before any piece has come back: it's kept, marked removed with the reason, and its pieces go back to where they were.",
    level: "full",
    input: { batchId: BATCH_ID, reason: { type: "string", maxLength: 500 } },
    required: ["batchId", "reason"],
    shows: async (tx, args) => {
      const batch = await getBatch(tx, args.batchId);
      return { id: batch.id, status: batch.status, sentDate: batch.sentOn, reference: `${batch.kind} batch, ${batch.pieces} pieces`, contactName: batch.contactName };
    },
    act: async (tx, args) => ({ batch: await removeBatch(tx, args.batchId, { reason: args.reason }) }),
  }),
];
