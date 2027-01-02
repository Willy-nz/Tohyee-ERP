import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { recordPayment } from "@/lib/invoices/payments";
import { lockInvoice } from "@/lib/invoices/service";
import { cmp, dec, isPositive, isZero, significantScale, sub, sum } from "@/lib/money/decimal";
import type { PlatformOrder } from "@/lib/sales-platforms/connector";
import { localDate, money, orderPayments } from "@/lib/sales-platforms/orders";

/** A checkout takes the money moments before it makes the order, so the two can fall either side of midnight. */
const SAME_CHECKOUT_MS = 60 * 60 * 1000;

type Receipt = { key: string; date: string; amount: string };
type Plan = { ok: true; receipts: Receipt[] } | { ok: false; message: string };

/** SPC61-SPC63. Only use dated money actually collected. The caller has
 * already checked the gateway. Gift card credit still uses GC2. */
export function shopifyReceipts(
  order: PlatformOrder,
  payments: ReturnType<typeof orderPayments>,
  store: string,
  orderDate: string,
  partial: boolean,
): Plan {
  const check = (why: string): Plan => ({ ok: false, message: `${order.name} ${why}. Check the payments in Shopify before filing GST.` });
  if (order.incomplete || order.test) return check("has an incomplete history or is a test order");
  if (partial && (!isPositive(payments.amount) || cmp(payments.amount, dec(order.total)) >= 0)) {
    return check("is marked partly paid but the payments don't leave a balance");
  }
  if (partial && (payments.giftCard || order.cancelledAt || order.refunds.length)) {
    return check("is partly paid with a gift card, cancellation or refund");
  }
  const receipts: Receipt[] = [];
  const seen = new Set<string>();
  const days = new Set<string>();
  for (const t of payments.received) {
    if (!t.processedAt || !Number.isFinite(Date.parse(t.processedAt))) return check("has a payment without a date");
    const paidOn = localDate(t.processedAt);
    // Paid in the same checkout just before midnight: on the order's day, as the invoice can't be before its order (SPC63).
    const sameCheckout = paidOn < orderDate && Date.parse(order.processedAt) - Date.parse(t.processedAt) <= SAME_CHECKOUT_MS;
    const date = sameCheckout ? orderDate : paidOn;
    if (date < orderDate) return check(`has a payment on ${date} before its order date ${orderDate}`);
    if (!t.externalId || seen.has(t.externalId)) return check("has a missing or repeated payment ID");
    if (t.currency !== order.currency || !isPositive(dec(t.amount)) || significantScale(dec(t.amount)) > 2) {
      return check("has a payment with an unexpected currency or amount");
    }
    seen.add(t.externalId);
    days.add(date);
    // Shopify transaction IDs survive reconnects. Never truncate a key.
    if (t.gateway !== "gift_card") receipts.push({ key: `sp:${store}:tx:${t.externalId}`, date, amount: money(t.amount) });
  }
  if (payments.giftCard && days.size > 1) return check("has a gift card and payments on different days");
  receipts.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
  return { ok: true, receipts };
}

/** Within the invoice savepoint. A later sync must account for every earlier
 * receipt before it can add the balance. Never turn a manual correction or
 * a changed transaction into an overpayment. */
export async function postReceipts(
  tx: OrgTx,
  invoiceId: string,
  receipts: Receipt[],
  accountCode: string,
  reference: string,
  source: string,
  continuing = false,
) {
  let pending = receipts;
  if (continuing) {
    const invoice = await lockInvoice(tx, invoiceId);
    const earlier = await tx.query<{ idempotency_key: string; amount: string; day: string; code: string; status: string }>(
      `select p.idempotency_key, p.amount::text, p.payment_date::text as day, a.code, p.status
         from customer_payments p join accounts a on a.id = p.bank_account_id
        where p.invoice_id = $1 and p.command_source = $2`,
      [invoiceId, source],
    );
    const known = new Map(receipts.map((receipt) => [receipt.key, receipt]));
    for (const row of earlier.rows) {
      const receipt = known.get(row.idempotency_key);
      if (!receipt || row.status !== "active" || receipt.date !== row.day || receipt.amount !== money(row.amount) || row.code !== accountCode) {
        throw new ValidationError("The payments in Shopify no longer match the earlier receipts. Check the order and the payment account.");
      }
      known.delete(row.idempotency_key);
    }
    pending = [...known.values()];
    const paid = sum(earlier.rows.map((row) => dec(row.amount)));
    if (!earlier.rowCount || invoice.status !== "approved" || !invoice.amountDue || cmp(sub(dec(invoice.total), paid), dec(invoice.amountDue)) !== 0) {
      throw new ValidationError("The invoice balance has changed in Tohyee. Check for payments or credits entered by hand.");
    }
  }
  const added = [];
  for (const receipt of pending) {
    const { payment } = await recordPayment(tx, invoiceId, {
      source, idempotencyKey: receipt.key, paymentDate: receipt.date, amount: receipt.amount, bankAccountCode: accountCode, reference,
    });
    if (!isZero(dec(payment.overpaymentAmount))) throw new ValidationError("The payment would exceed the invoice balance.");
    added.push(payment);
  }
  return added;
}

/** SPC63. When an older order comes through again, a single active receipt
 * for the whole sale may have combined money from different days. The
 * original posting and any filed returns must stay intact. */
export async function combinedReceiptWarning(tx: OrgTx, order: PlatformOrder, paymentId: string): Promise<string | null> {
  if (order.transactions.length < 2) return null;
  const { received, giftCard, amount } = orderPayments(order);
  if (giftCard || received.length < 2 || cmp(amount, dec(order.total)) !== 0) return null;
  const days = new Set(received.flatMap((t) => t.processedAt ? [localDate(t.processedAt)] : []));
  if (days.size < 2) return null;
  const found = await tx.query<{ day: string }>(
    "select payment_date::text as day from customer_payments where id = $1 and status = 'active' and amount = $2",
    [paymentId, money(amount)],
  );
  if (!found.rowCount) return null;
  return `${order.name} has one receipt of ${money(amount)} on ${found.rows[0].day} in Tohyee. Shopify shows payments on ${[...days].sort().join(", ")}. Check the dates and any GST returns. The receipt is unchanged.`;
}
