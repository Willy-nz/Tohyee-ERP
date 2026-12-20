import type { OrgTx } from "@/lib/db/org-transaction";
import { cmp, dec, type Decimal, isPositive, sub, sum } from "@/lib/money/decimal";
import type { PlatformOrder } from "@/lib/sales-platforms/connector";
import { money } from "@/lib/sales-platforms/orders";

/*
 * An order changed in the shop after Tohyee invoiced it (SPC56-SPC57): an
 * item added and a further payment taken. The invoice isn't changed and
 * nothing is posted for the added charge yet; what this does is say so, with
 * the figures, instead of leaving the books short without a word, and count
 * an invoice a person enters for it (same customer, the order's name as the
 * start of its reference) as part of the order.
 */

export type OrderCover = {
  invoiceNumber: string;
  invoiceTotal: Decimal;
  /** On other approved invoices for the same customer whose reference is the order's name, or starts with it and a space. */
  onOtherInvoices: Decimal;
  /** What the shop's total is over what's invoiced; zero or less when it's all in the books. */
  added: Decimal;
};

const likeEscaped = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

/** What's invoiced for the order against the shop's total now. Null when its invoice is voided or gone. */
export async function orderCover(tx: OrgTx, input: { invoiceId: string; order: PlatformOrder }): Promise<OrderCover | null> {
  const found = await tx.query<{ invoice_number: string; total: string; others: string }>(
    `select i.invoice_number, i.total::text,
            (select coalesce(sum(o.total), 0)::text from sales_invoices o
              where o.id <> i.id and o.contact_id = i.contact_id and o.status = 'approved' and o.currency_code = i.currency_code
                and (o.reference = $2 or o.reference like $3)) as others
       from sales_invoices i where i.id = $1 and i.status = 'approved'`,
    [input.invoiceId, input.order.name, `${likeEscaped(input.order.name)} %`],
  );
  const row = found.rows[0];
  if (!row) return null;
  const invoiceTotal = dec(row.total);
  const onOtherInvoices = dec(row.others);
  return { invoiceNumber: row.invoice_number, invoiceTotal, onOtherInvoices, added: sub(sub(dec(input.order.total), invoiceTotal), onOtherInvoices) };
}

/** The order's latest successful payments that come to exactly the amount, newest last; empty when none do. */
function paymentsFor(order: PlatformOrder, amount: Decimal): Array<{ amount: string; gateway: string | null; date: string | null }> {
  const received = order.transactions
    .filter((t) => t.status === "SUCCESS" && !t.test && (t.kind === "SALE" || t.kind === "CAPTURE"))
    .sort((a, b) => Date.parse(a.processedAt ?? "") - Date.parse(b.processedAt ?? ""));
  for (let start = received.length - 1; start >= 0; start -= 1) {
    const tail = received.slice(start);
    const total = sum(tail.map((t) => dec(t.amount)));
    if (cmp(total, amount) === 0) return tail.map((t) => ({ amount: money(t.amount), gateway: t.gateway, date: t.processedAt }));
    if (cmp(total, amount) > 0) return [];
  }
  return [];
}

/** The log's words for a charge added after invoicing (SPC56). `localDate` turns a time into the organisation's date. */
export function addedChargeMessage(order: PlatformOrder, cover: OrderCover, shop: string, localDate: (at: string) => string): string {
  const others = isPositive(cover.onOtherInvoices) ? `, with ${money(cover.onOtherInvoices)} more on other invoices with its reference` : "";
  const paid = paymentsFor(order, cover.added)
    .map((payment) => `${payment.amount} was paid${payment.gateway ? ` by ${payment.gateway}` : ""}${payment.date ? ` on ${localDate(payment.date)}` : ""}`)
    .join("; ");
  return (
    `${order.name} was changed in ${shop} after it was invoiced: its total there is now ${money(order.total)}, and ${cover.invoiceNumber} is ${money(cover.invoiceTotal)}${others}. ` +
    `The ${money(cover.added)} added isn't in the books (changes to an invoiced order aren't supported yet). ` +
    `Enter it by hand as an invoice for the same customer with the reference "${order.name} added items"${paid ? ` (${paid})` : ""}; Tohyee then counts it as part of this order.`
  );
}

/** Whether a log line is the one addedChargeMessage writes. */
export const isAddedChargeMessage = (message: string): boolean => / was changed in .+ after it was invoiced: /.test(message);

/** The log's words once a person's invoice has covered the change (SPC57). */
export function coveredMessage(order: PlatformOrder, cover: OrderCover, shop: string): string {
  return `${order.name}'s change in ${shop} is in the books now: ${cover.invoiceNumber} (${money(cover.invoiceTotal)}) and ${money(cover.onOtherInvoices)} on other invoices with its reference come to its ${money(order.total)}.`;
}
