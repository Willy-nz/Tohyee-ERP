import type { OrgTx } from "@/lib/db/org-transaction";
import type { PlatformOrder } from "@/lib/sales-platforms/connector";
import { paymentGateway, SHOPIFY_PAYMENTS_GATEWAY } from "@/lib/sales-platforms/orders";
import type { Posting } from "@/lib/sales-platforms/posting";
import { SALES_PLATFORM_LABELS } from "@/lib/sales-platforms/types";

type PaymentTarget = { ok: true; accountCode: string | null; leftOwing: boolean } | { ok: false; message: string; refuse?: boolean };

/** The payment method an order's money came through: WooCommerce's, or (Shopify) the gateway its payments went through. Null: nothing was paid through one. */
function methodOf(posting: Posting, order: PlatformOrder): { ok: true; id: string | null; title: string | null } | { ok: false; message: string; refuse?: boolean } {
  if (posting.platform === "woocommerce") {
    const method = order.paymentMethod;
    if (!method) return { ok: false, message: `${order.name} has no payment method, so Tohyee can't tell where its money went.` };
    return { ok: true, id: method.id, title: method.title };
  }
  const gateway = paymentGateway(order);
  if (!gateway.ok) return { ok: false, message: gateway.reason, refuse: true };
  return { ok: true, id: gateway.gateway, title: null };
}

/**
 * Where an order's money goes (WC2-WC8, SPC42-SPC46): the account its
 * payment method (WooCommerce) or gateway (Shopify) is mapped to, or left
 * owing for the bank feed to match. Shopify Payments always goes to the
 * clearing account, which its payouts clear. A method not seen before is
 * added to the settings' list (unmapped), so an admin can choose; until then
 * its orders wait rather than going to the wrong account.
 */
export async function paymentTarget(tx: OrgTx, posting: Posting, order: PlatformOrder): Promise<PaymentTarget> {
  const method = methodOf(posting, order);
  if (!method.ok) return method;
  // Nothing paid through a gateway (a Shopify order that came to 0.00): the clearing account, as before.
  if (method.id === null) return { ok: true, accountCode: posting.clearingAccountCode, leftOwing: false };
  await tx.query(
    `insert into sales_platform_payment_methods (connection_id, method, title) values ($1, $2, $3)
     on conflict (connection_id, method) do update set title = coalesce(excluded.title, sales_platform_payment_methods.title)
      where sales_platform_payment_methods.title is distinct from coalesce(excluded.title, sales_platform_payment_methods.title)`,
    [posting.connectionId, method.id.slice(0, 100), method.title?.slice(0, 200) ?? null],
  );
  if (posting.platform === "shopify" && method.id === SHOPIFY_PAYMENTS_GATEWAY) return { ok: true, accountCode: posting.clearingAccountCode, leftOwing: false };
  const mapped = posting.paymentMethods.get(method.id);
  if (!mapped || (!mapped.accountCode && !mapped.leftOwing)) {
    return { ok: false, message: `Choose where ${method.id}${method.title ? ` (${method.title})` : ""} payments go in the ${SALES_PLATFORM_LABELS[posting.platform]} settings.` };
  }
  // Only Shopify Payments payouts clear the Shopify clearing account (SPC45): another gateway's money there would never clear.
  if (posting.platform === "shopify" && mapped.accountCode !== null && mapped.accountCode === posting.clearingAccountCode) {
    return { ok: false, message: `${method.id} payments are set to go into ${mapped.accountCode}, the Shopify clearing account, which only Shopify Payments payouts clear. Choose where ${method.id} payments go in the Shopify settings.` };
  }
  return { ok: true, accountCode: mapped.accountCode, leftOwing: mapped.leftOwing };
}

/** Where a refund is paid back from: the account the order's payment went into, whatever the settings say now (SPC46); else as a new payment would go. */
export async function refundSource(tx: OrgTx, posting: Posting, order: PlatformOrder, paymentId: string | null): Promise<PaymentTarget> {
  if (paymentId !== null) {
    const found = await tx.query<{ code: string }>("select a.code from customer_payments p join accounts a on a.id = p.bank_account_id where p.id = $1", [paymentId]);
    if (found.rows[0]) return { ok: true, accountCode: found.rows[0].code, leftOwing: false };
  }
  return paymentTarget(tx, posting, order);
}

/** WooCommerce statuses of an order that's been placed and is waiting to be paid by bank transfer or similar (WC4). */
export const PLACED = ["ON_HOLD", "PROCESSING", "COMPLETED", "PAID"];
