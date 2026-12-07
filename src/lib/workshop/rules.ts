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
  /** A kit job no piece uses (WKS6): a kit sold on its own, finished once it's sent. */
  kitUnused?: boolean;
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
  // WKS6: a kit sold on its own is finished when it's sent; there's no piece waiting on its impression.
  const kitOnlySent = facts.kind === "kit" && facts.kitUnused === true && reached?.stage === "kit_sent";
  const next = kitOnlySent ? null : (stages[reachedIndex + 1] ?? null);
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

// The shop's own status (WKS2) ---------------------------------------------------------------

/** What a shop's order tag can mean. "none" is a tag that isn't a status. */
export const STATUS_TAG_STAGES = ["none", "kit_sent", "impression_received", "polished", "sent_to_client"] as const;
export type StatusTagStage = (typeof STATUS_TAG_STAGES)[number];
export const STATUS_TAG_WORDS: Record<StatusTagStage, string> = {
  none: "Not a status",
  kit_sent: "Kit sent",
  impression_received: "Impression received (in production)",
  polished: "Polished and finished (ready to send)",
  sent_to_client: "Sent to the client (completed)",
};

/** A tag as it's matched: lower case, with any leading symbols and a "status" label taken off ("⋮⋮ Status ➡ In production" is "in production"). */
export function statusTagKey(tag: string): string {
  const plain = tag.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return plain.replace(/^(order )?status /, "").trim().slice(0, 255);
}

/**
 * What a tag means until a person says (WKS2), from its words. Being made
 * is the furthest "in production" can be known to be: the impression is in,
 * but whether the piece is at the caster isn't said.
 */
export function guessStatusTagStage(key: string): StatusTagStage {
  if (/\b(completed?|shipped|dispatched|delivered|sent to (the )?(client|customer))\b/.test(key)) return "sent_to_client";
  if (/\b(shipping soon|ready to (ship|send)|ready|finished|polished)\b/.test(key)) return "polished";
  if (/\b(impressions? (received|back|arrived)|in production|in progress|being made|casting)\b/.test(key)) return "impression_received";
  if (/\bkit (sent|shipped|posted)\b/.test(key)) return "kit_sent";
  return "none";
}

/** The furthest stage a set of tags says, given what each means; null when none of them is a status. */
export function furthestStatusStage(stages: readonly StatusTagStage[]): RecordedStage | null {
  const order: RecordedStage[] = ["kit_sent", "impression_received", "polished", "sent_to_client"];
  let best = -1;
  for (const stage of stages) best = Math.max(best, stage === "none" ? -1 : order.indexOf(stage));
  return best < 0 ? null : order[best];
}

/** How long a job can sit at a stage before it's pointed at (WKB7): 21 days waiting on a customer or a supplier, 7 days on the workshop itself. */
export const SLOW_AFTER_DAYS = { customer: 21, away: 21, workshop: 7 } as const;
/** A promised day this close (today counts) is "due soon" (WKB9). */
export const DUE_SOON_DAYS = 3;

export const URGENCY_LEVELS = ["overdue", "soon", "slow", "normal"] as const;
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];
export const URGENCY_WORDS: Record<UrgencyLevel, string> = { overdue: "Overdue", soon: "Due soon or to redo", slow: "Sitting too long", normal: "On track" };

/** How pressing an open job is, and why (WKB7, WKB9). The lower the rank, the sooner it's looked at. */
export type JobUrgency = { level: UrgencyLevel; rank: number; why: string | null; dueIn: number | null };

/**
 * One rule for the board's order, its colours and "Needs a look" (WKB9):
 * past its promised day first, then to redo, then promised within three
 * days, then sitting too long (away, with the customer, in the workshop).
 * Nothing here is a priority somebody set: it's all read from the job.
 */
export function jobUrgency(job: {
  open: boolean;
  promisedOn: string | null;
  /** Days from today to the promised day; negative once it has passed. */
  dueIn: number | null;
  redo: "casting" | "plating" | null;
  reached: Stage | null;
  waitingOn: Stage | null;
  /** A kit is out and its impression isn't back. */
  kitOut: boolean;
  daysAtStage: number | null;
}): JobUrgency {
  const dueIn = job.open ? job.dueIn : null;
  if (!job.open) return { level: "normal", rank: 9, why: null, dueIn };
  const days = job.daysAtStage ?? 0;
  const away = job.waitingOn === "casting_received" || job.waitingOn === "plating_received";
  if (dueIn !== null && dueIn < 0) return { level: "overdue", rank: 0, why: `Promised by ${job.promisedOn}, ${-dueIn} day${dueIn === -1 ? "" : "s"} ago`, dueIn };
  if (job.redo) return { level: "soon", rank: 1, why: `${job.redo === "casting" ? "Casting" : "Plating"} came back to be redone`, dueIn };
  if (dueIn !== null && dueIn <= DUE_SOON_DAYS) return { level: "soon", rank: 2, why: dueIn === 0 ? "Promised for today" : `Promised by ${job.promisedOn}, in ${dueIn} day${dueIn === 1 ? "" : "s"}`, dueIn };
  if (away && days > SLOW_AFTER_DAYS.away) return { level: "slow", rank: 3, why: `Away at ${job.waitingOn === "casting_received" ? "casting" : "plating"} for ${days} days`, dueIn };
  if (job.kitOut && days > SLOW_AFTER_DAYS.customer) return { level: "slow", rank: 4, why: `Kit out for ${days} days, no impression back`, dueIn };
  if (!away && !job.kitOut && job.reached !== null && job.waitingOn !== null && days > SLOW_AFTER_DAYS.workshop) return { level: "slow", rank: 5, why: `Waiting on "${STAGE_WORDS[job.waitingOn]}" for ${days} days`, dueIn };
  return { level: "normal", rank: 9, why: null, dueIn };
}

/** Most pressing first (WKB9): by rank, then the nearest (or longest past) promised day, then the longest at its stage. */
export function byUrgency(a: { id: string; urgency: JobUrgency; daysAtStage: number | null }, b: { id: string; urgency: JobUrgency; daysAtStage: number | null }): number {
  if (a.urgency.rank !== b.urgency.rank) return a.urgency.rank - b.urgency.rank;
  const dueA = a.urgency.dueIn ?? Number.POSITIVE_INFINITY;
  const dueB = b.urgency.dueIn ?? Number.POSITIVE_INFINITY;
  if (dueA !== dueB) return dueA < dueB ? -1 : 1;
  if ((a.daysAtStage ?? 0) !== (b.daysAtStage ?? 0)) return (b.daysAtStage ?? 0) - (a.daysAtStage ?? 0);
  return Number(a.id) - Number(b.id);
}
