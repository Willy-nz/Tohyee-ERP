import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { assertSameRequest, requestHash } from "@/lib/idempotency";
import { dec, parseDecimalInput } from "@/lib/money/decimal";
import { financialYearEndMonth } from "@/lib/reports/financial";
import { basisFromRatio, DIVIDEND_BOOKED, type DividendBooked, type DividendCheck, dividendCheck } from "@/lib/tax/income/dividend-list";
import { incomeYearDates, money, shortDate } from "@/lib/tax/income/rules";
import { requireIncomeYear } from "@/lib/tax/income/years";
import { requireId, requireIdempotencyKey, requireOneOf, requireString } from "@/lib/validation";

/* The dividends list for an income year (ITX83-ITX85), and dividends found in the books to confirm. Nothing posts. */

export type Dividend = { id: string; incomeYear: number; paidOn: string; company: string; netReceived: string; imputationCredit: string; rwt: string; booked: DividendBooked; createdByEmail: string | null } & DividendCheck;

type Row = { id: string; request_hash: string; income_year: number; paid_on: string; company: string; net_received: string; imputation_credit: string; rwt: string; booked: DividendBooked; created_by_email: string | null };
const COLUMNS = "id::text, request_hash, income_year, paid_on::text, company, net_received::text, imputation_credit::text, rwt::text, booked, created_by_email";

function toDividend(row: Row): Dividend {
  const figures = { netReceived: row.net_received, imputationCredit: row.imputation_credit, rwt: row.rwt, booked: row.booked };
  return { id: row.id, incomeYear: row.income_year, paidOn: row.paid_on, company: row.company, ...figures, createdByEmail: row.created_by_email, ...dividendCheck(figures) };
}

export async function listDividends(tx: OrgTx, incomeYear: number): Promise<Dividend[]> {
  const result = await tx.query<Row>(`select ${COLUMNS} from income_tax_dividends d where income_year = $1 order by d.paid_on, d.id`, [incomeYear]);
  return result.rows.map(toDividend);
}

export async function addDividend(
  tx: OrgTx,
  input: { idempotencyKey: unknown; incomeYear: unknown; paidOn: unknown; company: unknown; netReceived: unknown; imputationCredit?: unknown; rwt?: unknown; booked: unknown },
): Promise<{ created: boolean; dividend: Dividend }> {
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const incomeYear = requireIncomeYear(input.incomeYear);
  const paidOn = parseIsoDate(input.paidOn, "paidOn");
  const company = requireString(input.company, "company", { maxLength: 100 });
  const netReceived = parseDecimalInput(input.netReceived, "netReceived", { maxScale: 2 });
  const orZero = (value: unknown, field: string) => (value == null || value === "" ? "0" : parseDecimalInput(value, field, { maxScale: 2, allowZero: true }));
  const imputationCredit = orZero(input.imputationCredit, "imputationCredit");
  const rwt = orZero(input.rwt, "rwt");
  const booked = requireOneOf(input.booked, "booked", DIVIDEND_BOOKED);
  const { start, end } = incomeYearDates(incomeYear, await financialYearEndMonth(tx));
  if (paidOn < start || paidOn > end) throw new ValidationError(`The ${incomeYear} income year is ${shortDate(start)} to ${shortDate(end)}. Add this dividend to the year it was paid in.`);
  const hash = requestHash("income_tax_dividend", { incomeYear, paidOn, company, netReceived, imputationCredit, rwt, booked });
  const existing = await tx.query<Row>(`select ${COLUMNS} from income_tax_dividends where idempotency_key = $1`, [idempotencyKey]);
  if (existing.rows[0]) {
    assertSameRequest(existing.rows[0].request_hash, hash, "dividend");
    return { created: false, dividend: toDividend(existing.rows[0]) };
  }
  const inserted = await tx.query<Row>(
    `insert into income_tax_dividends (idempotency_key, request_hash, income_year, paid_on, company, net_received, imputation_credit, rwt, booked, created_by_email)
     values ($1, $2, $3, $4::date, $5, $6::numeric, $7::numeric, $8::numeric, $9, $10) returning ${COLUMNS}`,
    [idempotencyKey, hash, incomeYear, paidOn, company, netReceived, imputationCredit, rwt, booked, tx.actor.email],
  );
  const dividend = toDividend(inserted.rows[0]);
  await writeAuditEvent(tx, { eventType: "income_tax.dividend_added", entityType: "income_tax_dividend", entityId: dividend.id, details: { incomeYear, paidOn, company, netReceived, imputationCredit, rwt, booked } });
  return { created: true, dividend };
}

export async function removeDividend(tx: OrgTx, idInput: unknown): Promise<void> {
  const id = requireId(idInput, "dividendId");
  const removed = await tx.query<Row>(`delete from income_tax_dividends where id = $1 returning ${COLUMNS}`, [id]);
  const row = removed.rows[0];
  if (!row) throw new NotFoundError("Dividend not found.");
  await writeAuditEvent(tx, {
    eventType: "income_tax.dividend_removed",
    entityType: "income_tax_dividend",
    entityId: id,
    details: { incomeYear: row.income_year, paidOn: row.paid_on, company: row.company, netReceived: row.net_received, imputationCredit: row.imputation_credit, rwt: row.rwt, booked: row.booked },
  });
}

/** A dividend the books or the imputation credit account show, for a person to check and add. */
export type FoundDividend = { key: string; paidOn: string; company: string; amount: string | null; imputationCredit: string | null; booked: DividendBooked | null };

/**
 * Money in on income accounts named as dividends, and the imputation credit
 * account's dividends received, that aren't on the list yet. A line and an
 * entry on the same day at exactly 28:72 or 28:100 are one dividend.
 */
export async function findDividends(tx: OrgTx, incomeYearInput: unknown): Promise<FoundDividend[]> {
  const incomeYear = requireIncomeYear(incomeYearInput);
  const { start, end } = incomeYearDates(incomeYear, await financialYearEndMonth(tx));
  const lines = await tx.query<{ id: string; date: string; amount: string; text: string }>(
    `select l.id::text, j.posting_date::text as date, l.credit_amount::text as amount, coalesce(nullif(l.description, ''), nullif(j.description, ''), j.reference) as text
       from ledger_journal_lines l join ledger_journals j on j.id = l.journal_id join accounts a on a.id = l.account_id
      where a.account_class = 'revenue' and a.name ~* '\\mdividends?\\M' and l.credit_amount > 0 and j.posting_date between $1::date and $2::date
        and j.correction_kind is distinct from 'reversal'
        and not exists (select 1 from ledger_journals r where r.related_journal_id = j.id and r.correction_kind = 'reversal')
      order by j.posting_date, l.id limit 200`,
    [start, end],
  );
  const entries = await tx.query<{ id: string; date: string; amount: string; text: string | null }>(
    "select id::text, entry_date::text as date, amount::text, description as text from ica_entries e where kind = 'dividend_received' and entry_date between $1::date and $2::date order by e.entry_date, e.id",
    [start, end],
  );
  const listed = await listDividends(tx, incomeYear);
  const same = (date: string, amount: string) => listed.some((entry) => entry.paidOn === date && [entry.netReceived, entry.full].some((value) => value === amount));
  const left = [...entries.rows];
  const found: FoundDividend[] = [];
  for (const line of lines.rows) {
    const amount = money(dec(line.amount));
    const at = left.findIndex((entry) => entry.date === line.date && basisFromRatio(dec(line.amount), dec(entry.amount)) !== null);
    const entry = at >= 0 ? left.splice(at, 1)[0] : null;
    const basis = entry ? basisFromRatio(dec(line.amount), dec(entry.amount)) : null;
    if (same(line.date, amount)) continue;
    found.push({ key: `line-${line.id}`, paidOn: line.date, company: line.text.slice(0, 100), amount, imputationCredit: entry?.amount ?? null, booked: basis === "net" ? "cash" : basis === "gross" ? "full" : null });
  }
  for (const entry of left) {
    if (listed.some((dividend) => dividend.paidOn === entry.date && dividend.imputationCredit === entry.amount)) continue;
    found.push({ key: `ica-${entry.id}`, paidOn: entry.date, company: (entry.text ?? "").slice(0, 100), amount: null, imputationCredit: entry.amount, booked: null });
  }
  return found;
}
