import { getGstRegistration, gstRegistrationForPeriod } from "@/lib/tax/registration";
import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { addDays } from "@/lib/financial-year";
import { formatDate } from "@/lib/format";
import { assertSameRequest, requestHash } from "@/lib/idempotency";
import { dec, toFixedString } from "@/lib/money/decimal";
import { basisChangeFor } from "@/lib/reports/gst-basis-change";
import { calculateGstBoxes, changedGstBoxes, type GstAdjustment, type GstBoxChange, type GstBoxes, type GstReturnFigures, parseGstAdjustments, parseGstPeriod, suggestedGstPeriod } from "@/lib/reports/gst-boxes";
import type { GstPeriodSetting } from "@/lib/gst-period";
import { figuresFrom, type GstDocumentType, type GstReturnLine, STORED_LINE_COLUMNS, STORED_LINE_FROM, storedLine, type StoredLineRow, workOut } from "@/lib/reports/gst-events";
import { finalReturnFor } from "@/lib/reports/gst-final-return";
import { assertNotHandledAsGap, gapNeedsAnswer, type GstGap, gstGapsBefore } from "@/lib/reports/gst-gaps";
import { type GstLateClaim, lateClaimsFor, parseExcludedLateClaims } from "@/lib/reports/gst-late-claims";
import { gstBasis, latestFiledGstPeriod, loadGstPeriodSetting } from "@/lib/reports/gst-periods";
import type { GstBasis } from "@/lib/tax/categories";
import { optionalSource, requireId, requireIdempotencyKey } from "@/lib/validation";

// The parts of the GST return, each in its own file.
export * from "@/lib/reports/gst-events";
export type { GstBasisChange } from "@/lib/reports/gst-basis-change";
export type { GstFinalReturn } from "@/lib/reports/gst-final-return";
export { answerGstGaps, type GstGap } from "@/lib/reports/gst-gaps";
export { type GstLateClaim, IRD_NOTE_OLD_PURCHASE, IRD_NOTE_OVER_LIMIT } from "@/lib/reports/gst-late-claims";
export { latestFiledGstPeriod, loadGstPeriodSetting } from "@/lib/reports/gst-periods";

const MONEY_SCALE = 2;
const money = (value: string) => toFixedString(dec(value), MONEY_SCALE);

/**
 * The period's own lines plus the late claims from earlier filed returns
 * that are included, and the boxes from all of them (LG1-LG14).
 */
async function workOutWithLateClaims(
  tx: OrgTx,
  basis: GstBasis,
  periodStart: string,
  periodEnd: string,
  adjustments: readonly GstAdjustment[],
  excluded: readonly string[],
): Promise<{ figures: GstReturnFigures; lines: GstReturnLine[]; lateClaims: GstLateClaim[]; gaps: GstGap[] }> {
  const own = await workOut(tx, basis, periodStart, periodEnd, adjustments);
  const gaps = await gstGapsBefore(tx, periodStart);
  const lateClaims = await lateClaimsFor(tx, periodStart, gaps, new Set(excluded));
  const lateLines = lateClaims.filter((claim) => claim.included).flatMap((claim) => claim.lines);
  const lines = [...own.lines, ...lateLines];
  return { figures: figuresFrom(lines, adjustments), lines, lateClaims, gaps };
}

export type FiledGstReturnSummary = {
  id: string;
  periodStart: string;
  periodEnd: string;
  basis: GstBasis;
  currencyCode: string;
  boxes: GstBoxes;
  filedAt: string;
  filedByEmail: string;
};

type FiledRow = {
  id: string;
  request_hash: string;
  period_start: string;
  period_end: string;
  gst_basis: GstBasis;
  currency_code: string;
  box5: string;
  box6: string;
  box7: string;
  box8: string;
  box9: string;
  box10: string;
  box11: string;
  box12: string;
  box13: string;
  box14: string;
  box15: string;
  sales_gst: string;
  purchases_gst: string;
  filed_at: string;
  filed_by_email: string;
};

const FILED_COLUMNS = `id::text, request_hash, period_start, period_end, gst_basis, currency_code,
  box5::text, box6::text, box7::text, box8::text, box9::text, box10::text, box11::text, box12::text, box13::text,
  box14::text, box15::text, sales_gst::text, purchases_gst::text, filed_at, filed_by_email`;

function toSummary(row: FiledRow): FiledGstReturnSummary {
  return {
    id: row.id,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    basis: row.gst_basis,
    currencyCode: row.currency_code,
    boxes: {
      box5: money(row.box5),
      box6: money(row.box6),
      box7: money(row.box7),
      box8: money(row.box8),
      box9: money(row.box9),
      box10: money(row.box10),
      box11: money(row.box11),
      box12: money(row.box12),
      box13: money(row.box13),
      box14: money(row.box14),
      box15: money(row.box15),
    },
    filedAt: row.filed_at,
    filedByEmail: row.filed_by_email,
  };
}

/** Filed returns that share at least one day with the period. */
async function overlappingReturns(tx: OrgTx, periodStart: string, periodEnd: string): Promise<FiledGstReturnSummary[]> {
  const result = await tx.query<FiledRow>(
    `select ${FILED_COLUMNS} from gst_returns
      where daterange(period_start, period_end, '[]') && daterange($1::date, $2::date, '[]')
      order by period_start`,
    [periodStart, periodEnd],
  );
  return result.rows.map(toSummary);
}

/**
 * Works out a GST return for a period, with any Box 9 and Box 13
 * adjustments. Nothing is stored.
 */
export async function calculateGstReturn(
  tx: OrgTx,
  input: { periodStart: unknown; periodEnd: unknown; adjustments?: unknown; excludedLateClaims?: unknown },
) {
  const { periodStart, periodEnd, months } = parseGstPeriod(input.periodStart, input.periodEnd);
  const adjustments = parseGstAdjustments(input.adjustments);
  const excluded = parseExcludedLateClaims(input.excludedLateClaims);
  const basis = await gstBasis(tx, { lock: false });
  const { figures, lines, lateClaims, gaps } = await workOutWithLateClaims(tx, basis, periodStart, periodEnd, adjustments, excluded);
  const registrationEnded = await registrationEndedIn(tx, periodStart, periodEnd);
  return {
    periodStart,
    periodEnd,
    months,
    basis,
    currencyCode: tx.baseCurrency,
    ...figures,
    adjustments,
    lines,
    /** Lines dated in earlier filed returns' periods that they didn't count (LG1-LG7). */
    lateClaims,
    /** Earlier periods with no return in Tohyee, and how a person said each was handled (LG8-LG12). */
    gaps,
    /** Filed returns that cover any day of this period. */
    filedReturns: await overlappingReturns(tx, periodStart, periodEnd),
    /** The IR546 adjustment when the basis changed since the last filed return. */
    basisChange: await basisChangeFor(tx, basis, periodStart),
    /** NR6: GST registration ended in this period; the fixed assets still held then, as a reminder (not worked out). */
    registrationEnded,
    /** NR9: on the final return, the GST in what's still owed that no later return will count. */
    finalReturn: registrationEnded ? await finalReturnFor(tx, basis, periodEnd) : null,
    /**  (GSR11-GSR14): whether the registration covers all, part or none of the period, and whether it's confirmed. */
    registration: gstRegistrationForPeriod(await getGstRegistration(tx), periodStart, periodEnd),
  };
}

/**
 * NR6: when GST registration ends in this period, the final return may need
 * GST on assets still held. Tohyee lists the fixed assets held on that date
 * as a reminder; it doesn't work the GST out (it needs each one's market
 * value).
 */
async function registrationEndedIn(
  tx: OrgTx,
  periodStart: string,
  periodEnd: string,
): Promise<{ until: string; assetsHeld: Array<{ assetNumber: string; name: string; cost: string }> } | null> {
  const registration = await getGstRegistration(tx);
  const until = registration.registered ? registration.until : null;
  if (until === null || until < periodStart || until > periodEnd) return null;
  const held = await tx.query<{ asset_number: string; name: string; cost: string }>(
    `select a.asset_number, a.name, a.cost::text as cost
       from fixed_assets a
      where a.purchase_date <= $1::date and a.status <> 'archived'
        and not exists (select 1 from fixed_asset_disposals d where d.asset_id = a.id and d.status = 'active' and d.disposal_date <= $1::date)
      order by a.asset_number`,
    [until],
  );
  return { until, assetsHeld: held.rows.map((row) => ({ assetNumber: row.asset_number, name: row.name, cost: row.cost })) };
}

/**
 * Filed GST returns, latest first, with the GST period setting and the
 * period the GST return opens on (GP4).
 */
export async function listGstReturns(
  tx: OrgTx,
  input: { today?: unknown } = {},
): Promise<{
  gstReturns: FiledGstReturnSummary[];
  periodSetting: GstPeriodSetting | null;
  suggestedPeriod: { periodStart: string; periodEnd: string } | null;
}> {
  const today = parseOptionalIsoDate(input.today, "today") ?? todayIsoDate();
  const result = await tx.query<FiledRow>(`select ${FILED_COLUMNS} from gst_returns order by period_start desc`);
  const periodSetting = await loadGstPeriodSetting(tx);
  return {
    gstReturns: result.rows.map(toSummary),
    periodSetting,
    suggestedPeriod: suggestedGstPeriod(periodSetting, await latestFiledGstPeriod(tx), today),
  };
}

export type FiledGstReturn = FiledGstReturnSummary & {
  months: number;
  gstOnTransactions: GstReturnFigures["gstOnTransactions"];
  adjustments: GstAdjustment[];
  lines: GstReturnLine[];
  /** The figures worked out now for the same period, basis and adjustments. */
  current: GstReturnFigures | null;
  /** Why the current figures couldn't be worked out, if they couldn't. */
  currentError: string | null;
  changedSinceFiled: boolean;
  changes: GstBoxChange[];
  /** This period's lines that later returns claimed late, or took back off (LG2). */
  claimedLater: Array<{
    gstReturn: { id: string; periodStart: string; periodEnd: string };
    documentType: GstDocumentType;
    documentNumber: string;
    contactName: string;
    eventDate: string;
    reversal: boolean;
    gst: string;
  }>;
};

async function loadGstReturn(tx: OrgTx, id: string): Promise<FiledRow | null> {
  const result = await tx.query<FiledRow>(`select ${FILED_COLUMNS} from gst_returns where id = $1`, [id]);
  return result.rows[0] ?? null;
}

/**
 * A filed return exactly as it was filed, and whether the figures worked out
 * now for the same period differ ("Changed since filed"), box by box.
 */
export async function getGstReturn(tx: OrgTx, gstReturnIdInput: unknown): Promise<FiledGstReturn> {
  const id = requireId(gstReturnIdInput, "gstReturnId");
  const row = await loadGstReturn(tx, id);
  if (!row) {
    throw new NotFoundError("GST return not found.");
  }
  const summary = toSummary(row);
  const adjustments = await tx.query<{ box: "9" | "13"; description: string; amount: string }>(
    `select box, description, amount::text from gst_return_adjustments where gst_return_id = $1 order by line_order`,
    [id],
  );
  const lines = await tx.query<StoredLineRow>(
    `select ${STORED_LINE_COLUMNS} from ${STORED_LINE_FROM}
      where l.gst_return_id = $1 order by l.line_order`,
    [id],
  );
  // Lines of this return's period that later returns claimed late (LG2).
  const claimedLater = await tx.query<{
    gst_return_id: string;
    period_start: string;
    period_end: string;
    document_type: GstDocumentType;
    document_number: string;
    contact_name: string;
    event_date: string;
    late_reversal: boolean;
    gst: string;
  }>(
    `select r.id::text as gst_return_id, r.period_start::text, r.period_end::text, l.document_type, l.document_number,
            l.contact_name, l.event_date::text, l.late_reversal, sum(l.gst_amount)::text as gst
       from gst_return_lines l join gst_returns r on r.id = l.gst_return_id
      where l.late_from_return_id = $1
      group by r.id, r.period_start, r.period_end, l.document_type, l.document_number, l.contact_name, l.event_date, l.late_reversal
      order by r.period_start, l.event_date, l.document_number`,
    [id],
  );
  const storedAdjustments = adjustments.rows.map((adjustment) => ({ ...adjustment, amount: money(adjustment.amount) }));
  const storedFigures = calculateGstBoxes({
    box5: summary.boxes.box5,
    box6: summary.boxes.box6,
    box11: summary.boxes.box11,
    salesGst: row.sales_gst,
    purchasesGst: row.purchases_gst,
    adjustments: storedAdjustments,
  });

  let current: GstReturnFigures | null = null;
  let currentError: string | null = null;
  // Always on the basis it was filed on, even if the organisation's has changed (G19).
  try {
    current = (await workOut(tx, row.gst_basis, row.period_start, row.period_end, storedAdjustments)).figures;
  } catch (error) {
    if (!(error instanceof ValidationError)) throw error;
    currentError = error.message;
  }
  const changes = current ? changedGstBoxes(summary.boxes, current.boxes) : [];
  return {
    ...summary,
    months: parseGstPeriod(row.period_start, row.period_end).months,
    gstOnTransactions: storedFigures.gstOnTransactions,
    adjustments: storedAdjustments,
    lines: lines.rows.map(storedLine),
    current,
    currentError,
    changedSinceFiled: changes.length > 0,
    changes,
    claimedLater: claimedLater.rows.map((entry) => ({
      gstReturn: { id: entry.gst_return_id, periodStart: entry.period_start, periodEnd: entry.period_end },
      documentType: entry.document_type,
      documentNumber: entry.document_number,
      contactName: entry.contact_name,
      eventDate: entry.event_date,
      reversal: entry.late_reversal,
      gst: money(entry.gst),
    })),
  };
}

/**
 * Marks a return as filed: stores the period, basis, adjustments, every box
 * and the counted lines as they are now, with who filed it. Idempotent. Two
 * filed returns can't cover the same day. Filing posts no journal and sends
 * nothing to IRD.
 */
export async function fileGstReturn(
  tx: OrgTx,
  input: {
    source?: unknown;
    idempotencyKey: unknown;
    periodStart: unknown;
    periodEnd: unknown;
    adjustments?: unknown;
    excludedLateClaims?: unknown;
  },
  /** `today` is for tests and the demo farm, which file as at a date of their own; it never comes from a request. */
  options: { today?: string } = {},
): Promise<{ created: boolean; gstReturn: FiledGstReturn }> {
  const source = optionalSource(input.source);
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const { periodStart, periodEnd } = parseGstPeriod(input.periodStart, input.periodEnd);
  const adjustments = parseGstAdjustments(input.adjustments);
  const excluded = parseExcludedLateClaims(input.excludedLateClaims);
  // Returns filed before late claims existed hashed without the list; keep that so retries still match.
  const hash = requestHash("gst_return", excluded.length ? { periodStart, periodEnd, adjustments, excludedLateClaims: excluded } : { periodStart, periodEnd, adjustments });

  // One filing at a time, so overlapping periods and retries are checked
  // against every return filed before this one. Also keeps the basis steady.
  const basis = await gstBasis(tx, { lock: true });
  const existing = await tx.query<{ id: string; request_hash: string }>(
    "select id::text, request_hash from gst_returns where command_source = $1 and idempotency_key = $2",
    [source, idempotencyKey],
  );
  if (existing.rows[0]) {
    assertSameRequest(existing.rows[0].request_hash, hash, "GST return");
    return { created: false, gstReturn: await getGstReturn(tx, existing.rows[0].id) };
  }
  // G8a: a filed return's figures are stored for good, and a period that's still running can still change.
  // A retry of a return already filed (above) is answered first, so this never turns a filed return away.
  const today = options.today ?? todayIsoDate();
  if (periodEnd >= today) {
    throw new ValidationError(
      `The GST period ${formatDate(periodStart)} to ${formatDate(periodEnd)} hasn't ended yet, so its return can't be marked as filed. It can be from ${formatDate(addDays(periodEnd, 1))}.`,
    );
  }
  //  (GSR12): a period with no GST registration has no return to file; it isn't a nil return.
  const registration = gstRegistrationForPeriod(await getGstRegistration(tx), periodStart, periodEnd);
  if (registration.status === "not_registered") throw new ValidationError(registration.note);
  const overlapping = await overlappingReturns(tx, periodStart, periodEnd);
  if (overlapping.length > 0) {
    const filed = overlapping[0];
    throw new ConflictError(
      `A GST return for ${filed.periodStart} to ${filed.periodEnd} has already been filed, and returns can't cover the same day twice. Amending a filed return isn't supported yet.`,
    );
  }

  const { figures, lines, lateClaims, gaps } = await workOutWithLateClaims(tx, basis, periodStart, periodEnd, adjustments, excluded);
  await assertNotHandledAsGap(tx, periodStart, periodEnd);
  // G25: whether the adjustment for a change of basis is in this return decides how entries dated before it are treated later.
  const basisChange = await basisChangeFor(tx, basis, periodStart);
  const suggestion = basisChange?.suggestion ?? null;
  const basisChangeAdjusted =
    basisChange === null
      ? null
      : suggestion === null || adjustments.some((adjustment) => adjustment.box === suggestion.box && adjustment.amount === suggestion.amount);
  const reversals = new Set(lateClaims.filter((claim) => claim.reversal).flatMap((claim) => claim.lines));
  const counted = lines
    .filter((line) => line.boxes.length > 0)
    .map((line) => ({ ...line, lateFromReturnId: line.lateFrom?.gstReturnId ?? null, lateFromGapId: line.lateFrom?.gapAnswerId ?? null, lateReversal: reversals.has(line) }));
  const { boxes, gstOnTransactions } = figures;
  const inserted = await tx.query<{ id: string }>(
    `insert into gst_returns (command_source, idempotency_key, request_hash, period_start, period_end, gst_basis,
                              currency_code, box5, box6, box7, box8, box9, box10, box11, box12, box13, box14, box15,
                              sales_gst, purchases_gst, adjustment_count, line_count, filed_by_user_id, filed_by_email, basis_change_adjusted)
     values ($1, $2, $3, $4, $5, $6, $7, $8::numeric, $9::numeric, $10::numeric, $11::numeric, $12::numeric,
             $13::numeric, $14::numeric, $15::numeric, $16::numeric, $17::numeric, $18::numeric, $19::numeric,
             $20::numeric, $21, $22, $23, $24, $25)
     returning id::text`,
    [
      source,
      idempotencyKey,
      hash,
      periodStart,
      periodEnd,
      basis,
      tx.baseCurrency,
      boxes.box5,
      boxes.box6,
      boxes.box7,
      boxes.box8,
      boxes.box9,
      boxes.box10,
      boxes.box11,
      boxes.box12,
      boxes.box13,
      boxes.box14,
      boxes.box15,
      gstOnTransactions.sales,
      gstOnTransactions.purchases,
      adjustments.length,
      counted.length,
      tx.actor.userId,
      tx.actor.email,
      basisChangeAdjusted,
    ],
  );
  const id = inserted.rows[0].id;
  if (adjustments.length > 0) {
    await tx.query(
      `insert into gst_return_adjustments (gst_return_id, line_order, box, description, amount)
       select $1, entry.ordinality, entry.value->>'box', entry.value->>'description', (entry.value->>'amount')::numeric
         from jsonb_array_elements($2::jsonb) with ordinality as entry(value, ordinality)`,
      [id, JSON.stringify(adjustments)],
    );
  }
  if (counted.length > 0) {
    await tx.query(
      `insert into gst_return_lines (gst_return_id, line_order, side, event_type, event_date, document_type,
                                     document_id, document_number, reference, contact_id, contact_name,
                                     document_line_order, description, tax_code, category, tax_rate, amount,
                                     gst_amount, boxes, settled_amount, document_total, late_from_return_id, late_reversal, late_from_gap_id)
       select $1, entry.ordinality, entry.value->>'side', entry.value->>'eventType', (entry.value->>'eventDate')::date,
              entry.value->>'documentType', (entry.value->>'documentId')::bigint, entry.value->>'documentNumber',
              entry.value->>'reference', (entry.value->>'contactId')::bigint, entry.value->>'contactName',
              (entry.value->>'documentLineOrder')::integer, entry.value->>'description', entry.value->>'taxCode',
              entry.value->>'category', (entry.value->>'taxRate')::numeric, (entry.value->>'amount')::numeric,
              (entry.value->>'gst')::numeric,
              array(select jsonb_array_elements_text(entry.value->'boxes')),
              (entry.value->>'settledAmount')::numeric, (entry.value->>'documentTotal')::numeric,
              (entry.value->>'lateFromReturnId')::bigint, coalesce((entry.value->>'lateReversal')::boolean, false),
              (entry.value->>'lateFromGapId')::bigint
         from jsonb_array_elements($2::jsonb) with ordinality as entry(value, ordinality)`,
      [id, JSON.stringify(counted)],
    );
  }
  await writeAuditEvent(tx, {
    eventType: "gst_return.filed",
    entityType: "gst_return",
    entityId: id,
    details: {
      periodStart,
      periodEnd,
      basis,
      box15: boxes.box15,
      adjustments: adjustments.length,
      lines: counted.length,
      ...(basisChangeAdjusted === null ? {} : { basisChangeAdjusted }),
      ...(gaps.some(gapNeedsAnswer) ? { periodsWithNoReturn: gaps.filter(gapNeedsAnswer).map((gap) => `${gap.periodStart} to ${gap.periodEnd}`) } : {}),
      ...(lateClaims.length
        ? { lateClaimsIncluded: lateClaims.filter((claim) => claim.included).length, lateClaimsLeftOut: lateClaims.filter((claim) => !claim.included).length }
        : {}),
    },
  });
  return { created: true, gstReturn: await getGstReturn(tx, id) };
}
