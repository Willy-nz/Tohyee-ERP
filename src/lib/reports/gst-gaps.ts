import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { addDays } from "@/lib/financial-year";
import { formatDate } from "@/lib/format";
import { assertSameRequest, requestHash } from "@/lib/idempotency";
import { add, dec, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import { gstPeriodContaining, gstPeriodEnd } from "@/lib/reports/gst-boxes";
import type { GstPeriodSetting } from "@/lib/gst-period";
import { type GstEvent, readGstEvents } from "@/lib/reports/gst-events";
import { gstBasis, loadGstPeriodSetting } from "@/lib/reports/gst-periods";
import type { GstBasis } from "@/lib/tax/categories";
import { getGstRegistration } from "@/lib/tax/registration";
import { optionalSource, requireIdempotencyKey, requireOneOf } from "@/lib/validation";

/**
 * GST periods with no return in Tohyee (LG8-LG12): between filed returns, or
 * before the first one with something dated in them. No return here doesn't
 * mean none was filed with Inland Revenue, so nothing is claimed until a
 * person says how the period was handled: filed outside Tohyee (nothing is
 * claimed), or missed (its GST is offered as late claims).
 */

export const GST_GAP_ANSWERS = ["filed_elsewhere", "missed", "cleared"] as const;
export type GstGapAnswer = (typeof GST_GAP_ANSWERS)[number];

export type GstGap = {
  periodStart: string;
  periodEnd: string;
  /** Before the first return filed in Tohyee, or a missing return after it. */
  kind: "before_first" | "missing_return";
  /** The basis its GST counts on: the next filed return's, or the organisation's now. */
  basis: GstBasis;
  /** How many transactions with GST are dated in it, and their GST. */
  entries: number;
  salesGst: string;
  purchasesGst: string;
  answer: "filed_elsewhere" | "missed" | null;
  answerId: string | null;
  answeredAt: string | null;
  answeredByEmail: string | null;
  /** Said to be filed outside Tohyee, but what's dated in it has changed since. */
  changedSinceAnswered: boolean;
};

type Range = { start: string; end: string };
type FiledRange = Range & { basis: GstBasis };
type Answer = Range & {
  id: string;
  answer: GstGapAnswer;
  entryCount: number;
  salesGst: string;
  purchasesGst: string;
  answeredAt: string;
  answeredByEmail: string;
};

const EARLIEST = "0001-01-01";
const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
const monthEnd = (start: string) => gstPeriodEnd(start, 1);

async function filedRanges(tx: OrgTx): Promise<FiledRange[]> {
  const found = await tx.query<FiledRange>(
    `select period_start::text as start, period_end::text as "end", gst_basis as basis from gst_returns order by period_start`,
  );
  return found.rows;
}

async function loadAnswers(tx: OrgTx): Promise<Answer[]> {
  const found = await tx.query<Answer>(
    `select id::text, period_start::text as start, period_end::text as "end", answer, entry_count as "entryCount", sales_gst::text as "salesGst",
            purchases_gst::text as "purchasesGst", answered_at as "answeredAt", answered_by_email as "answeredByEmail"
       from gst_gap_answers order by gst_gap_answers.id desc`,
  );
  return found.rows;
}

/** The latest answer covering a month, or null when there's none (or it was taken back). `answers` is latest first. */
function answerFor(answers: readonly Answer[], month: string): Answer | null {
  const latest = answers.find((entry) => entry.start <= month && month <= entry.end);
  return latest && latest.answer !== "cleared" ? latest : null;
}

/** The basis a period with no return counts on (LG9): a change of basis is adjusted for at the end of the return before the gap. */
function basisFor(filed: readonly FiledRange[], end: string, current: GstBasis): GstBasis {
  return filed.find((entry) => entry.start > end)?.basis ?? current;
}

function totals(events: readonly GstEvent[]): { entries: number; salesGst: string; purchasesGst: string } {
  const entries = new Set<string>();
  let sales = ZERO_DECIMAL;
  let purchases = ZERO_DECIMAL;
  for (const { line, settlementId } of events) {
    if (line.boxes.length === 0) continue;
    entries.add([line.eventType, line.documentType, line.documentId, settlementId ?? ""].join(":"));
    if (line.side === "sales") sales = add(sales, dec(line.gst));
    else purchases = add(purchases, dec(line.gst));
  }
  return { entries: entries.size, salesGst: toFixedString(sales, 2), purchasesGst: toFixedString(purchases, 2) };
}

/** The filing period a month is in: the setting's own, else counted in lots of `months` from `anchor`. */
function chunkOf(setting: GstPeriodSetting | null, month: string, anchor: string, months: number): string {
  if (setting) return gstPeriodContaining(setting, month).periodEnd;
  const index = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  return String(Math.floor((index(month) - index(anchor)) / months));
}

/**
 * The periods before `before` with no return in Tohyee, oldest first, with
 * how each was handled. Periods outside the GST registration are left out,
 * and so is anything before the first return with nothing dated in it.
 */
export async function gstGapsBefore(tx: OrgTx, before: string): Promise<GstGap[]> {
  const registration = await getGstRegistration(tx);
  if (!registration.registered) return [];
  const filed = await filedRanges(tx);
  const current = await gstBasis(tx, { lock: false });
  const setting = await loadGstPeriodSetting(tx);
  const answers = await loadAnswers(tx);

  const spans: Array<Range & { kind: GstGap["kind"]; anchor: string; months: number }> = [];
  let from: string | null = null;
  let months = filed[0] ? monthsIn(filed[0]) : 2;
  for (const entry of [...filed.filter((row) => row.start < before), { start: before, end: before }]) {
    const end = addDays(entry.start, -1);
    if (from === null) spans.push({ start: EARLIEST, end, kind: "before_first", anchor: entry.start, months });
    else if (from <= end) spans.push({ start: from, end, kind: "missing_return", anchor: from, months });
    if (entry.start !== before) months = monthsIn(entry);
    from = addDays(entry.end, 1);
  }

  const gaps: GstGap[] = [];
  for (const span of spans) {
    const start = registration.from !== null && registration.from > span.start ? monthStart(registration.from) : span.start;
    const end = registration.until !== null && registration.until < span.end ? monthEnd(monthStart(registration.until)) : span.end;
    if (start > end) continue;
    const basis = basisFor(filed, span.end, current);
    const events = await readGstEvents(tx, basis, start, end);
    const counted = events.filter((event) => event.line.boxes.length > 0).map((event) => event.line.eventDate).sort();
    if (span.kind === "before_first" && counted.length === 0) continue;

    // Before the first return, start at the filing period the oldest entry is in.
    let firstMonth = start;
    if (span.kind === "before_first") {
      const period = (month: string) => chunkOf(setting, month, span.anchor, span.months);
      firstMonth = monthStart(counted[0]);
      for (let earlier = monthStart(addDays(firstMonth, -1)); earlier >= start && period(earlier) === period(firstMonth); earlier = monthStart(addDays(earlier, -1))) {
        firstMonth = earlier;
      }
    }
    // Months go together by answer, else by filing period.
    const groups = new Map<string, { answer: Answer | null; months: string[] }>();
    for (let month = firstMonth; month <= end; month = addDays(monthEnd(month), 1)) {
      const answer = answerFor(answers, month);
      const key = answer ? `answer ${answer.id}` : `period ${chunkOf(setting, month, span.anchor, span.months)}`;
      const group = groups.get(key) ?? { answer, months: [] };
      group.months.push(month);
      groups.set(key, group);
    }
    for (const { answer, months: covered } of groups.values()) {
      const inGroup = new Set(covered);
      const found = totals(events.filter((event) => inGroup.has(monthStart(event.line.eventDate))));
      if (span.kind === "before_first" && found.entries === 0) continue;
      // Compared only when the answer's whole period is still open, so filing part of it doesn't look like a change.
      const whole = answer !== null && covered.length === monthsIn(answer);
      gaps.push({
        periodStart: covered[0],
        periodEnd: monthEnd(covered[covered.length - 1]),
        kind: span.kind,
        basis,
        ...found,
        answer: answer ? (answer.answer as "filed_elsewhere" | "missed") : null,
        answerId: answer?.id ?? null,
        answeredAt: answer?.answeredAt ?? null,
        answeredByEmail: answer?.answeredByEmail ?? null,
        changedSinceAnswered:
          whole &&
          answer.answer === "filed_elsewhere" &&
          (answer.entryCount !== found.entries ||
            toFixedString(dec(answer.salesGst), 2) !== found.salesGst ||
            toFixedString(dec(answer.purchasesGst), 2) !== found.purchasesGst),
      });
    }
  }
  return gaps.sort((a, b) => (a.periodStart < b.periodStart ? -1 : 1));
}

function monthsIn(range: Range): number {
  const index = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
  return index(range.end) - index(range.start) + 1;
}

/** Gaps that still need a person: not answered, or changed since they were said to be filed elsewhere. */
export function gapNeedsAnswer(gap: GstGap): boolean {
  return gap.answer === null || gap.changedSinceAnswered;
}

/** Whether every month of the period was said to be filed outside Tohyee. */
export async function filedElsewhere(tx: OrgTx, periodStart: string, periodEnd: string): Promise<boolean> {
  const answers = await loadAnswers(tx);
  for (let month = periodStart; month <= periodEnd; month = addDays(monthEnd(month), 1)) {
    if (answerFor(answers, month)?.answer !== "filed_elsewhere") return false;
  }
  return true;
}

/** The later return that already claimed GST from a missed period sharing a day with this one, or null. */
async function claimedFrom(tx: OrgTx, start: string, end: string): Promise<string | null> {
  const found = await tx.query<{ period_start: string; period_end: string }>(
    `select r.period_start::text, r.period_end::text
       from gst_return_lines l join gst_returns r on r.id = l.gst_return_id
      where l.late_from_gap_id is not null and l.event_date between $1 and $2
      order by r.period_start limit 1`,
    [start, end],
  );
  const row = found.rows[0];
  return row ? `${formatDate(row.period_start)} to ${formatDate(row.period_end)}` : null;
}

/** LG12: a period handled as a gap can't also be filed, or its GST would be returned twice. */
export async function assertNotHandledAsGap(tx: OrgTx, periodStart: string, periodEnd: string): Promise<void> {
  const label = `${formatDate(periodStart)} to ${formatDate(periodEnd)}`;
  const claimed = await claimedFrom(tx, periodStart, periodEnd);
  if (claimed) {
    throw new ConflictError(`GST dated in ${label} was already claimed as late in the return for ${claimed}, so a return for ${label} would count it twice.`);
  }
  const answers = await loadAnswers(tx);
  for (let month = periodStart; month <= periodEnd; month = addDays(monthEnd(month), 1)) {
    if (answerFor(answers, month)?.answer === "filed_elsewhere") {
      throw new ConflictError(
        `${label} includes ${formatDate(month)} to ${formatDate(monthEnd(month))}, which was marked as filed outside Tohyee. If it wasn't, change that answer first (Periods with no return, on the next period's GST return).`,
      );
    }
  }
}

/**
 * Records how periods with no return were handled. The same answer can be
 * given for several periods at once. Idempotent; the latest answer counts,
 * and "cleared" takes one back.
 */
export async function answerGstGaps(
  tx: OrgTx,
  input: { source?: unknown; idempotencyKey: unknown; answer: unknown; periods: unknown },
  options: { today?: string } = {},
): Promise<{ created: boolean }> {
  const source = optionalSource(input.source);
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const answer = requireOneOf(input.answer, "answer", GST_GAP_ANSWERS);
  if (!Array.isArray(input.periods) || input.periods.length === 0 || input.periods.length > 200) {
    throw new ValidationError("periods must be a list of 1 to 200 periods, each with periodStart and periodEnd.");
  }
  const periods = input.periods
    .map((entry: unknown) => {
      const record = (entry ?? {}) as Record<string, unknown>;
      return { start: parseIsoDate(record.periodStart, "periodStart"), end: parseIsoDate(record.periodEnd, "periodEnd") };
    })
    .sort((a, b) => (a.start < b.start ? -1 : 1));
  const hash = requestHash("gst_gap_answer", { answer, periods });

  // Takes turns with filing, so an answer can't change under a return being filed.
  const current = await gstBasis(tx, { lock: true });
  const existing = await tx.query<{ request_hash: string }>(
    "select request_hash from gst_gap_answers where command_source = $1 and idempotency_key = $2 limit 1",
    [source, idempotencyKey],
  );
  if (existing.rows[0]) {
    assertSameRequest(existing.rows[0].request_hash, hash, "GST period answer");
    return { created: false };
  }

  const today = options.today ?? todayIsoDate();
  const filed = await filedRanges(tx);
  let previousEnd = "";
  for (const period of periods) {
    const label = `${formatDate(period.start)} to ${formatDate(period.end)}`;
    if (!period.start.endsWith("-01") || period.end < period.start || monthEnd(monthStart(period.end)) !== period.end) {
      throw new ValidationError(`${label} isn't whole calendar months.`);
    }
    if (period.start <= previousEnd) throw new ValidationError("The periods overlap each other.");
    previousEnd = period.end;
    if (period.end >= today) throw new ValidationError(`${label} hasn't ended yet.`);
    if (filed.some((entry) => entry.start <= period.end && period.start <= entry.end)) {
      throw new ConflictError(`A GST return covering part of ${label} has already been filed in Tohyee.`);
    }
    const claimed = answer === "missed" ? null : await claimedFrom(tx, period.start, period.end);
    if (claimed) {
      throw new ConflictError(`GST dated in ${label} was already claimed as late in the return for ${claimed}, so it has to stay as missed.`);
    }
    const basis = basisFor(filed, period.end, current);
    const found = totals(await readGstEvents(tx, basis, period.start, period.end));
    const inserted = await tx.query<{ id: string }>(
      `insert into gst_gap_answers (command_source, idempotency_key, request_hash, period_start, period_end, answer, entry_count,
                                    sales_gst, purchases_gst, answered_by_user_id, answered_by_email)
       values ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9::numeric, $10, $11) returning id::text`,
      [source, idempotencyKey, hash, period.start, period.end, answer, found.entries, found.salesGst, found.purchasesGst, tx.actor.userId, tx.actor.email],
    );
    await writeAuditEvent(tx, {
      eventType: "gst_gap.answered",
      entityType: "gst_gap_answer",
      entityId: inserted.rows[0].id,
      details: { periodStart: period.start, periodEnd: period.end, answer, basis, ...found },
    });
  }
  return { created: true };
}
