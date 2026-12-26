import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { abs, add, cmp, dec, isPositive, neg, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import { loadBasisChanges, SORTABLE_TIME } from "@/lib/reports/gst-basis-change";
import { eventsForEarlierPeriod } from "@/lib/reports/gst-basis-view";
import {
  type GstDocumentType,
  type GstEventType,
  type GstLateSource,
  type GstReturnLine,
  STORED_LINE_COLUMNS,
  STORED_LINE_FROM,
  storedLine,
  type StoredLineRow,
} from "@/lib/reports/gst-events";
import type { GstGap } from "@/lib/reports/gst-gaps";
import type { GstBasis } from "@/lib/tax/categories";

const MONEY_SCALE = 2;

/** A late claim: one transaction's lines dated in an earlier period that weren't counted for it (LG1-LG14). */
export type GstLateClaim = {
  /** Stable while nothing changes; pass it in excludedLateClaims to leave it out. */
  key: string;
  from: GstLateSource;
  side: "sales" | "purchases";
  eventType: GstEventType;
  eventDate: string;
  documentType: GstDocumentType;
  documentId: string;
  documentNumber: string;
  contactName: string;
  /** Including GST, and its GST; negative when it takes off what was counted. */
  amount: string;
  gst: string;
  /** True when it counted in the return but has since changed or gone, so it's taken back off. */
  reversal: boolean;
  included: boolean;
  /** Why it's left out of the figures and can't be included, when Tohyee can't tell what's right (G25); else null. */
  held: string | null;
  /** What IRD says, when its rules differ; shown, never enforced. */
  irdNote: string | null;
  lines: GstReturnLine[];
};

export const IRD_NOTE_OLD_PURCHASE = "IRD says GST on purchases more than 2 years old can only be claimed in a few cases.";
export const IRD_NOTE_OVER_LIMIT =
  "IRD says changes over $1,000 (or over the lower of $10,000 and 2% of output tax) should be fixed by amending the earlier return.";
const IRD_LIMIT = "1000";

/** Identifies a counted line, so lines can be matched between what was filed and what's there now. */
function lineIdentity(line: GstReturnLine): string {
  return [line.eventType, line.eventDate, line.documentType, line.documentId, line.documentLineOrder, line.amount, line.gst].join("|");
}

/** Two years before a date, as YYYY-MM-DD (29 Feb goes to 28 Feb). */
export function twoYearsBefore(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(Date.UTC(year - 2, month - 1, day));
  if (target.getUTCMonth() !== month - 1) target.setUTCDate(0);
  return target.toISOString().slice(0, 10);
}

/** An earlier period late claims can come from: a filed return's, or one a person said was missed. */
type LateSource = {
  from: GstLateSource;
  keyPrefix: string;
  basis: GstBasis;
  filedAt: string | null;
  /** What's already accounted for: what its return counted, and what later returns claimed or took back off. */
  accounted: StoredLineRow[];
};

async function lateSources(tx: OrgTx, periodStart: string, gaps: readonly GstGap[]): Promise<LateSource[]> {
  const filed = await tx.query<{ id: string; period_start: string; period_end: string; gst_basis: GstBasis; filed_at: string }>(
    `select id::text, period_start::text, period_end::text, gst_basis, ${SORTABLE_TIME("filed_at")} as filed_at
       from gst_returns where period_end < $1 order by period_start`,
    [periodStart],
  );
  const sources: LateSource[] = [];
  for (const earlier of filed.rows) {
    const accounted = await tx.query<StoredLineRow>(
      `select ${STORED_LINE_COLUMNS} from ${STORED_LINE_FROM}
        where (l.gst_return_id = $1 and l.late_from_return_id is null and l.late_from_gap_id is null) or l.late_from_return_id = $1
        order by l.gst_return_id, l.line_order`,
      [earlier.id],
    );
    sources.push({
      from: { gstReturnId: earlier.id, periodStart: earlier.period_start, periodEnd: earlier.period_end },
      keyPrefix: earlier.id,
      basis: earlier.gst_basis,
      filedAt: earlier.filed_at,
      accounted: accounted.rows,
    });
  }
  for (const gap of gaps) {
    if (gap.answer !== "missed") continue;
    const accounted = await tx.query<StoredLineRow>(
      `select ${STORED_LINE_COLUMNS} from ${STORED_LINE_FROM}
        where l.late_from_gap_id is not null and l.event_date between $1 and $2
        order by l.gst_return_id, l.line_order`,
      [gap.periodStart, gap.periodEnd],
    );
    sources.push({
      from: { gstReturnId: null, gapAnswerId: gap.answerId!, periodStart: gap.periodStart, periodEnd: gap.periodEnd },
      keyPrefix: "gap",
      basis: gap.basis,
      filedAt: null,
      accounted: accounted.rows,
    });
  }
  return sources;
}

const HELD_FOREIGN = "A foreign-currency sale paid while sales count when they're paid (the payments basis), which isn't supported yet. It's left out: work it out and add an adjustment.";
const HELD_RATE = "It has standard-rated GST at a rate other than 15%, which isn't supported. It's left out: work it out and add an adjustment.";

type LateLine = { line: GstReturnLine; reversal: boolean; held: string | null };

/**
 * The late claims a return for this period would offer: for every return
 * filed for an earlier period, and every earlier period a person said was
 * missed, the lines worked out now that haven't been counted, and the lines
 * counted that are no longer there (taken back off). Each transaction is one
 * claim; it's included unless its key is in `excluded` or it's held.
 */
export async function lateClaimsFor(tx: OrgTx, periodStart: string, gaps: readonly GstGap[], excluded: ReadonlySet<string>): Promise<GstLateClaim[]> {
  const changes = await loadBasisChanges(tx);
  const claims: GstLateClaim[] = [];
  for (const source of await lateSources(tx, periodStart, gaps)) {
    const events = await eventsForEarlierPeriod(
      tx,
      { basis: source.basis, start: source.from.periodStart, end: source.from.periodEnd, filedAt: source.filedAt },
      changes,
    );
    // What's accounted for, by identity, less what was taken back off.
    const remaining = new Map<string, GstReturnLine[]>();
    for (const row of source.accounted) {
      const line = storedLine(row);
      if (row.late_reversal) {
        const bucket = remaining.get(lineIdentity({ ...line, amount: negText(line.amount), gst: negText(line.gst) }));
        bucket?.pop();
      } else {
        const identity = lineIdentity(line);
        remaining.set(identity, [...(remaining.get(identity) ?? []), line]);
      }
    }
    const late: LateLine[] = [];
    for (const event of events) {
      if (event.line.boxes.length === 0) continue;
      const bucket = remaining.get(lineIdentity(event.line));
      if (bucket && bucket.length > 0) {
        bucket.pop();
        continue;
      }
      const problem = event.problem === null ? null : event.problem.kind === "foreign_sale" ? HELD_FOREIGN : HELD_RATE;
      late.push({ line: { ...event.line, lateFrom: source.from }, reversal: false, held: event.held ?? problem });
    }
    for (const bucket of remaining.values()) {
      for (const line of bucket) {
        late.push({ line: { ...line, amount: negText(line.amount), gst: negText(line.gst), lateFrom: source.from }, reversal: true, held: null });
      }
    }
    const groups = new Map<string, LateLine[]>();
    for (const entry of late) {
      const { line } = entry;
      const key = [source.keyPrefix, entry.reversal ? "reversal" : "claim", line.eventType, line.documentType, line.documentId, line.eventDate, ...(entry.held ? ["held"] : [])].join(":");
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    }
    for (const [key, entries] of groups) {
      const { line: first, reversal, held } = entries[0];
      const amount = entries.reduce((total, entry) => add(total, dec(entry.line.amount)), ZERO_DECIMAL);
      const gst = entries.reduce((total, entry) => add(total, dec(entry.line.gst)), ZERO_DECIMAL);
      claims.push({
        key,
        from: source.from,
        side: first.side,
        eventType: first.eventType,
        eventDate: first.eventDate,
        documentType: first.documentType,
        documentId: first.documentId,
        documentNumber: first.documentNumber,
        contactName: first.contactName,
        amount: toFixedString(amount, MONEY_SCALE),
        gst: toFixedString(gst, MONEY_SCALE),
        reversal,
        included: held === null && !excluded.has(key),
        held,
        irdNote: null,
        lines: entries.map((entry) => entry.line),
      });
    }
  }
  await addIrdNotes(tx, periodStart, claims);
  return claims;
}

/**
 * IRD's rules, as notes only (LG5, LG6): missed input tax (a purchase that
 * adds GST to claim) has the 2-year rule; everything else adds up toward the
 * $1,000 limit for fixing in a later return.
 *
 * The 2 years run from the earlier of the invoice and payment dates to the
 * start of the period it's claimed in (GST Act s 20(3), IS 23/07; LG13).
 */
async function addIrdNotes(tx: OrgTx, periodStart: string, claims: GstLateClaim[]): Promise<void> {
  const cutoff = twoYearsBefore(periodStart);
  const missedInputTax = (claim: GstLateClaim) => claim.side === "purchases" && isPositive(dec(claim.gst));
  const earliest = await earliestPurchaseDates(tx, claims.filter(missedInputTax));
  let otherTotal = ZERO_DECIMAL;
  for (const claim of claims) {
    if (claim.included && !missedInputTax(claim)) otherTotal = add(otherTotal, abs(dec(claim.gst)));
  }
  const overLimit = cmp(otherTotal, dec(IRD_LIMIT)) > 0;
  for (const claim of claims) {
    if (missedInputTax(claim)) {
      const documentDate = earliest.get(`${claim.documentType}:${claim.documentId}`) ?? claim.eventDate;
      if ((documentDate < claim.eventDate ? documentDate : claim.eventDate) < cutoff) claim.irdNote = IRD_NOTE_OLD_PURCHASE;
    } else if (overLimit && claim.included) {
      claim.irdNote = IRD_NOTE_OVER_LIMIT;
    }
  }
}

/** The earlier of each purchase's invoice (or oldest receipt) date and its first payment. */
async function earliestPurchaseDates(tx: OrgTx, claims: readonly GstLateClaim[]): Promise<Map<string, string>> {
  if (claims.length === 0) return new Map();
  const ids = (type: GstDocumentType) => claims.filter((claim) => claim.documentType === type).map((claim) => claim.documentId);
  const found = await tx.query<{ key: string; earliest: string }>(
    `select 'bill:' || b.id as key,
            least(b.bill_date, (select min(p.payment_date) from supplier_payments p where p.bill_id = b.id and p.status = 'active'))::text as earliest
       from bills b where b.id = any($1::bigint[])
     union all
     select 'expense_claim:' || x.id,
            least((select min(r.receipt_date) from expense_claim_receipts r where r.claim_id = x.id),
                  (select min(p.payment_date) from expense_claim_payments p where p.claim_id = x.id and p.status = 'active'))::text
       from expense_claims x where x.id = any($2::bigint[])`,
    [ids("bill"), ids("expense_claim")],
  );
  return new Map(found.rows.map((row) => [row.key, row.earliest]));
}

function negText(value: string): string {
  return toFixedString(neg(dec(value)), MONEY_SCALE);
}

/** Parses the keys of late claims to leave out. */
export function parseExcludedLateClaims(input: unknown): string[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.some((entry) => typeof entry !== "string" || entry.length > 200)) {
    throw new ValidationError("excludedLateClaims must be a list of late claim keys.");
  }
  return [...new Set(input as string[])].sort();
}
