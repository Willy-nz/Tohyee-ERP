import { parseIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { dec, sum, toFixedString } from "@/lib/money/decimal";
import { requireAccounting } from "@/lib/organisations/accounting-switch";
import { comparePayout, groupBankMatches } from "@/lib/sales-platforms/compare-payout";
import { loadPayouts, refusalOf, settlementOf } from "@/lib/sales-platforms/payout-reconcile";
import { requireId } from "@/lib/validation";

const money = (value: string) => toFixedString(dec(value), 2);
const total = (values: string[]) => toFixedString(sum(values.map(value => dec(value))), 2);

/** Settlement cohort by issue date, with current posting status. Clearing is a separate, dated GL balance. */
export async function shopifyLedger(tx: OrgTx, id: unknown, start: unknown, end: unknown) {
  await requireAccounting(tx);
  const connectionId = requireId(id, "connectionId");
  const from = parseIsoDate(start, "from");
  const to = parseIsoDate(end, "to");
  if (from > to) throw new ValidationError("Choose a start date on or before the end date.");
  const store = (await tx.query<{store_domain:string; clearing_account_id:string|null}>(
    "select store_domain, clearing_account_id from sales_platform_connections where id = $1 and platform = 'shopify'",
    [connectionId],
  )).rows[0];
  if (!store) throw new ValidationError("Choose a Shopify connection.");
  const payouts = await loadPayouts(tx, [connectionId], from, to);
  // Match by store and external ID across reconnects. Count only the cash side of posted charges and receipts.
  const transactions = await tx.query<{external_id:string; amount:string}>(
    `select d.external_id, sum(l.debit_amount - l.credit_amount)::text as amount
       from sales_platform_documents d
       join bank_transactions b on b.id in (d.bank_transaction_id, d.receipt_bank_transaction_id) and b.status = 'posted'
       join ledger_journal_lines l on l.journal_id = b.journal_id and l.account_id = b.account_id
      where d.platform = 'shopify' and d.store_domain = $1 and d.record_kind = 'payout'
        and d.external_id = any($2::text[]) group by d.external_id`,
    [store.store_domain, payouts.map(p => p.external_id)],
  );
  const byPayout = new Map(transactions.rows.map(row => [row.external_id, money(row.amount)]));
  const rows = groupBankMatches(payouts).map(({payout: p, dates}) => {
    const settlement = settlementOf(p);
    const costs = byPayout.get(p.external_id) ?? "0.00";
    const posted = p.bank_amount === null ? null : money(p.bank_amount);
    const expectedCosts = settlement ? total([settlement.fees, settlement.adjustments, settlement.chargebacks]) : null;
    const check = comparePayout({
      net: p.net, direction: p.direction, currency: p.currency_code, base: tx.baseCurrency, posted, costs, expectedCosts,
      matched: dates.length > 0, missing: p.orders_not_in_books.length,
      addsUp: settlement?.addsUp ?? null, paid: p.status === "PAID",
    });
    return {
      ...check, id: p.external_id, date: p.issued_on, currency: p.currency_code, status: p.status,
      settlement, costs, expectedCosts, posted, journalId: p.journal_id, matchedOn: dates,
      missing: p.orders_not_in_books, reason: refusalOf(p),
    };
  });
  const account = (await tx.query<{code:string; opening:string; closing:string; movement:string}>(
    `select a.code,
       coalesce(sum(l.debit_amount-l.credit_amount) filter (where j.posting_date < $2::date),0)::text as opening,
       coalesce(sum(l.debit_amount-l.credit_amount) filter (where j.posting_date between $2::date and $3::date),0)::text as movement,
       coalesce(sum(l.debit_amount-l.credit_amount) filter (where j.posting_date <= $3::date),0)::text as closing
     from accounts a left join ledger_journal_lines l on l.account_id = a.id
     left join ledger_journals j on j.id = l.journal_id where a.id = $1 group by a.code`,
    [store.clearing_account_id, from, to],
  )).rows[0];
  const clearing = account ? { code: account.code, opening: money(account.opening), movement: money(account.movement), closing: money(account.closing) } : null;
  const comparable = rows.filter(row => row.currency === tx.baseCurrency && row.status === "PAID");
  return {
    from, to, rows, clearing, base: tx.baseCurrency,
    expected: total(comparable.map(row => row.expected)),
    posted: total(comparable.map(row => row.posted ?? "0.00")),
    outstanding: rows.filter(row => row.issues.length).length,
    excluded: rows.length - comparable.length,
  };
}

export type ShopifyLedger = Awaited<ReturnType<typeof shopifyLedger>>;
