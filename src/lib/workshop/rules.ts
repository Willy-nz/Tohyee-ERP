/*
 * The words and rules of made-to-order jobs (WK1-WK16), safe to use in the
 * browser: the stages a job goes through, in order, and how a job's stage
 * is worked out from what's known about it.
 */

export const JOB_KINDS = ["piece", "kit"] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export const PRODUCT_KINDS = ["piece", "kit", "not_a_job"] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];
export const PRODUCT_KIND_WORDS: Record<ProductKind, string> = { piece: "A piece to make", kit: "A kit", not_a_job: "Not a job" };

export const STAGES = [
  "invoiced",
  "paid",
  "kit_sent",
  "impression_received",
  "sent_to_casting",
  "casting_received",
  "polished",
  "sent_to_plating",
  "plating_received",
  "sent_to_client",
] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_WORDS: Record<Stage, string> = {
  invoiced: "Invoiced",
  paid: "Paid",
  kit_sent: "Kit sent",
  impression_received: "Impression received",
  sent_to_casting: "Sent to casting",
  casting_received: "Casting received",
  polished: "Polished and finished",
  sent_to_plating: "Sent to plating",
  plating_received: "Plating received",
  sent_to_client: "Sent to the client",
};

/** What a job is waiting on, said as the thing to do next. */
export const WAITING_WORDS: Record<Stage, string> = {
  invoiced: "To invoice",
  paid: "Waiting on payment",
  kit_sent: "Kit to send",
  impression_received: "Waiting on the impression",
  sent_to_casting: "To send to casting",
  casting_received: "At casting",
  polished: "To polish and finish",
  sent_to_plating: "To send to plating",
  plating_received: "At plating",
  sent_to_client: "To send to the client",
};

/** The stages a person records, because nothing else can tell. */
export const RECORDED_STAGES = ["kit_sent", "impression_received", "polished", "sent_to_client"] as const;
export type RecordedStage = (typeof RECORDED_STAGES)[number];

export const BATCH_KINDS = ["casting", "plating"] as const;
export type BatchKind = (typeof BATCH_KINDS)[number];
export const BATCH_WORDS: Record<BatchKind, string> = { casting: "Casting", plating: "Plating" };

export const WEIGHT_SOURCES = ["typed", "asked", "photo"] as const;
export type WeightSource = (typeof WEIGHT_SOURCES)[number];

/** A product's name without its variant, lower case: "Sterling Silver Impression Necklace - Round / 45cm" is "sterling silver impression necklace". */
export function productKey(description: string): string {
  const name = description.split(" - ")[0].trim().toLowerCase().replace(/\s+/g, " ");
  return name.slice(0, 300) || description.trim().toLowerCase().slice(0, 300);
}

/** What a product is taken to be until someone says: a kit when its name says so, else a piece to make. */
export function guessProductKind(key: string): ProductKind {
  return /\bkits?\b/.test(key) ? "kit" : "piece";
}

/** The metal a product's name gives, if it does. Gold vermeil is silver, plated. */
export function guessMetal(description: string): string | null {
  const text = description.toLowerCase();
  const carat = /\b(9|10|14|18|22|24)\s?(ct|k|kt|carat)\b/.exec(text);
  if (carat && !text.includes("plated") && !text.includes("vermeil")) return `${carat[1]}ct gold`;
  if (text.includes("vermeil") || text.includes("sterling") || text.includes("silver")) return "Sterling silver";
  return null;
}

/** Whether a product's name says it's plated. */
export function guessPlated(description: string): boolean {
  return /\b(vermeil|plated)\b/i.test(description);
}

export type StageHow = "worked_out" | "recorded";
export type StageEntry = { stage: Stage; on: string | null; how: StageHow | null };

/** What's known about one job, from the order, the books, the batches and what's been recorded. */
export type JobFacts = {
  kind: JobKind;
  plated: boolean;
  invoicedOn: string | null;
  paidOn: string | null;
  /** The day the shop marked the order line sent. */
  lineSentOn: string | null;
  /** The whole line was refunded. */
  refunded: boolean;
  recorded: Partial<Record<RecordedStage, string>>;
  casting: BatchFacts | null;
  plating: BatchFacts | null;
  /** The kit job this piece uses, when it has one. */
  kit: Pick<JobFacts, "lineSentOn" | "recorded"> | null;
};
export type BatchFacts = { sentOn: string; receivedOn: string | null; outcome: "back" | "redo" | null };

export type JobProgress = {
  stages: StageEntry[];
  /** The furthest stage reached. */
  reached: Stage | null;
  reachedOn: string | null;
  /** The next stage after it; null when the job is done. */
  waitingOn: Stage | null;
  state: "open" | "done" | "cancelled";
  /** Its last casting or plating came back needing to go again. */
  redo: "casting" | "plating" | null;
};

function entry(stage: Stage, worked: string | null, recorded: string | null | undefined): StageEntry {
  // What a person recorded stands over what was worked out, e.g. when the shop has the wrong day.
  if (recorded) return { stage, on: recorded, how: "recorded" };
  return worked ? { stage, on: worked, how: "worked_out" } : { stage, on: null, how: null };
}

function away(stage: Stage, batch: BatchFacts | null, part: "sent" | "received"): StageEntry {
  // A batch that came back needing to go again counts for nothing: the piece is waiting to be sent again.
  if (!batch || batch.outcome === "redo") return { stage, on: null, how: null };
  const on = part === "sent" ? batch.sentOn : batch.receivedOn;
  return { stage, on, how: on ? "worked_out" : null };
}

/**
 * Where a job is at (WK3-WK9). Each stage has the day it happened, or
 * none. The job has reached the furthest stage with a day; it's waiting on
 * the one after. A kit job ends when its impression is back; a piece ends
 * when it's sent to the client. A piece with no kit has no "kit sent"
 * stage, and one that isn't plated has no plating stages.
 */
export function jobProgress(facts: JobFacts): JobProgress {
  const stages: StageEntry[] = [entry("invoiced", facts.invoicedOn, null), entry("paid", facts.paidOn, null)];
  if (facts.kind === "kit") {
    stages.push(entry("kit_sent", facts.lineSentOn, facts.recorded.kit_sent), entry("impression_received", null, facts.recorded.impression_received));
  } else {
    if (facts.kit) stages.push(entry("kit_sent", facts.kit.lineSentOn, facts.kit.recorded.kit_sent));
    stages.push(entry("impression_received", null, facts.kit ? facts.kit.recorded.impression_received : facts.recorded.impression_received));
    stages.push(away("sent_to_casting", facts.casting, "sent"), away("casting_received", facts.casting, "received"));
    stages.push(entry("polished", null, facts.recorded.polished));
    if (facts.plated) stages.push(away("sent_to_plating", facts.plating, "sent"), away("plating_received", facts.plating, "received"));
    stages.push(entry("sent_to_client", facts.lineSentOn, facts.recorded.sent_to_client));
  }
  let reachedIndex = -1;
  stages.forEach((stage, index) => {
    if (stage.on) reachedIndex = index;
  });
  const reached = reachedIndex >= 0 ? stages[reachedIndex] : null;
  const next = stages[reachedIndex + 1] ?? null;
  const redo = facts.kind === "piece" ? (facts.plating?.outcome === "redo" ? "plating" : facts.casting?.outcome === "redo" ? "casting" : null) : null;
  return {
    stages,
    reached: reached?.stage ?? null,
    reachedOn: reached?.on ?? null,
    waitingOn: next?.stage ?? null,
    state: next === null ? "done" : facts.refunded ? "cancelled" : "open",
    redo: next === null ? null : redo,
  };
}
