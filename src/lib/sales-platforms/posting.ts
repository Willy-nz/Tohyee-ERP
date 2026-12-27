import { formatDate } from "@/lib/format";
import { depositAlreadyInBooks, type DepositInBooks } from "@/lib/sales-platforms/payout-doubles";
import { createTransfer, createBankTransaction } from "@/lib/bank/transactions";
import { createContact } from "@/lib/contacts/service";
import { applyCreditNote } from "@/lib/credit-notes/applications";
import { approveCreditNote, createCreditNote } from "@/lib/credit-notes/service";
import { refundCreditNote } from "@/lib/credit-notes/refunds";
import type { OrgTx } from "@/lib/db/org-transaction";
import { HttpError } from "@/lib/errors";
import type { AmountsMode } from "@/lib/invoices/amounts";
import { recordPayment } from "@/lib/invoices/payments";
import { approveInvoice, getInvoice, voidInvoice } from "@/lib/invoices/service";
import { cmp, dec, type Decimal, isPositive, isZero, sub } from "@/lib/money/decimal";
import { getOrganisationSettings } from "@/lib/organisations/settings";
import { approveSalesOrder, cancelSalesOrder, createSalesOrder, invoiceSalesOrder } from "@/lib/sales-orders/service";
import type { PlatformCustomer, PlatformOrder, PlatformPayout } from "@/lib/sales-platforms/connector";
import { type LogInput, writeLog } from "@/lib/sales-platforms/log";
import {
  type LinkedItem,
  type PostingRules,
  PAID_STATUSES,
  SHOPIFY_PAYMENTS_GATEWAY,
  giftCardGst,
  gstWaitReason,
  localDate,
  money,
  orderAmountsMode,
  orderPayments,
  paymentGateway,
  planOrder,
  type PayoutLine,
  planPayout,
  planRefund,
} from "@/lib/sales-platforms/orders";
import { addedChargeMessage, coveredMessage, isAddedChargeMessage, orderCover } from "@/lib/sales-platforms/order-edits";
import { SALES_PLATFORM_LABELS, type SalesPlatform, type SyncResult } from "@/lib/sales-platforms/types";
import { enteredByHandMessage, refundEnteredByHand, refundHasCreditNote, refundPaidByHand } from "@/lib/sales-platforms/refund-recheck";
import { restockSent } from "@/lib/sales-platforms/sent-cancelled";
import { closeHeld, countSent, holdAfterInvoicing, holdLines, refundHeld, saveHeld, takeRefundFromHeld } from "@/lib/sales-platforms/when-sent";

export { ordersHeld } from "@/lib/sales-platforms/when-sent";
import { isOverseas } from "@/lib/tax/exports";

/**
 * Posting a platform's orders, refunds and payouts (examples SPC11-SPC23) through Tohyee's own documents: sales orders, invoices,
 * customer payments, credit notes and their refunds, transfers and spend
 * money. Each goes through the same service as a person's would, so period
 * locks, stock and every other rule apply. What each Shopify record became is
 * remembered in sales_platform_documents (by store and Shopify ID), so
 * nothing is posted twice. Runs inside the caller's transaction: no network.
 */

const SOURCE = "sales-platform";

/** The connection's posting settings plus the organisation's, ready for planning. */
export type Posting = PostingRules & {
  connectionId: string;
  platform: SalesPlatform;
  storeDomain: string;
  startDate: string;
  /** The instant the start date begins in New Zealand. */
  startInstant: string;
  /** Shopify's clearing, payout and fees accounts; null for WooCommerce, which has no payouts. */
  clearingAccountId: string | null;
  clearingAccountCode: string | null;
  payoutAccountCode: string | null;
  feesAccountCode: string | null;
  /**
   * Where each payment method's money goes: WooCommerce's payment methods (WC2-WC8), or Shopify's payment
   * gateways (SPC42-SPC46; shopify_payments always goes to the clearing account, which its payouts clear).
   */
  paymentMethods: Map<string, { accountCode: string | null; leftOwing: boolean }>;
  /** Where disputed amounts go, and the bank account Shopify's reserve sits in (SPC25-SPC31); null until chosen. */
  chargebacksAccountCode: string | null;
  reserveAccountCode: string | null;
  /** The contact guest checkouts go to, or null to refuse them. */
  guestContactId: string | null;
  /** Sales when sent's Income in advance account (SWS1), or null when it's off. */
  salesWhenSentAccountCode: string | null;
};

export type PostingContext = {
  posting: Posting;
  source: "sync" | "webhook";
  counts: SyncResult;
  /** Brings the order's customer in as a contact (stage 1's rules) and returns the linked contact, or null if it couldn't be. */
  contactFor: (customer: PlatformCustomer) => Promise<string | null>;
};

type ConnectionSettingsRow = {
  id: string;
  platform: SalesPlatform;
  store_domain: string;
  post_to_accounts: boolean;
  start_date: string | null;
  clearing_account_id: string | null;
  clearing_code: string | null;
  payout_code: string | null;
  fees_code: string | null;
  sales_code: string | null;
  shipping_code: string | null;
  untaxed_code: string | null;
  untaxed_rate: string | null;
  chargebacks_code: string | null;
  reserve_code: string | null;
  guest_contact_id: string | null;
  when_sent_code: string | null;
  gift_card_code: string | null;
};

/**
 * GC2: what gift cards paid for an order, taken out of the gift card account
 * as a credit note applied to the order's invoice. Its GST was counted when
 * the card was sold, so the credit note takes that much GST back off the
 * order's, which counted it again.
 */
async function redeemGiftCards(
  tx: OrgTx,
  posting: Posting,
  input: { order: PlatformOrder; id: string; invoiceId: string; contactId: string; date: string; amount: Decimal; amountsMode: AmountsMode; taxCode: string | null },
): Promise<void> {
  const { creditNote } = await createCreditNote(tx, {
    source: SOURCE,
    idempotencyKey: keyFor(posting, "order", input.id, "gift-card"),
    contactId: input.contactId,
    creditNoteDate: input.date,
    reference: `${input.order.name} gift card`,
    amountsMode: input.amountsMode,
    lines: [
      {
        description: `Paid with a gift card (${input.order.name})`,
        quantity: "1",
        unitPrice: money(input.amount),
        accountCode: posting.giftCardAccountCode!,
        taxCode: input.taxCode,
      },
    ],
  });
  await approveCreditNote(tx, creditNote.id, { source: SOURCE, idempotencyKey: keyFor(posting, "order", input.id, "gift-card-approve") });
  await applyCreditNote(tx, creditNote.id, {
    source: SOURCE,
    idempotencyKey: keyFor(posting, "order", input.id, "gift-card-apply"),
    applicationDate: input.date,
    applications: [{ invoiceId: input.invoiceId, amount: money(input.amount) }],
  });
}

/**
 * The posting settings, or null when posting is off (nothing is fetched or
 * posted then, SPC21). `startInstant` is when the start date begins in the
 * business time zone.
 */
export async function loadPosting(tx: OrgTx, connectionId: string, startInstant: (date: string) => string): Promise<Posting | null> {
  const found = await tx.query<ConnectionSettingsRow>(
    `select c.id, c.platform, c.store_domain, c.post_to_accounts, c.start_date::text as start_date, c.clearing_account_id,
            clearing.code as clearing_code, payout.code as payout_code, fees.code as fees_code, sales.code as sales_code,
            shipping.code as shipping_code, untaxed.code as untaxed_code, untaxed.rate::text as untaxed_rate, c.guest_contact_id::text,
            chargebacks.code as chargebacks_code, reserve.code as reserve_code, when_sent.code as when_sent_code,
            gift_card.code as gift_card_code
       from sales_platform_connections c
       left join accounts gift_card on gift_card.id = c.gift_card_account_id
       left join accounts when_sent on when_sent.id = c.sales_when_sent_account_id
       left join accounts clearing on clearing.id = c.clearing_account_id
       left join accounts payout on payout.id = c.payout_account_id
       left join accounts fees on fees.id = c.fees_account_id
       left join accounts sales on sales.id = c.sales_account_id
       left join accounts shipping on shipping.id = c.shipping_account_id
       left join accounts chargebacks on chargebacks.id = c.chargebacks_account_id
       left join accounts reserve on reserve.id = c.reserve_account_id
       left join tax_codes untaxed on untaxed.id = c.untaxed_tax_code_id
      where c.id = $1`,
    [connectionId],
  );
  const row = found.rows[0];
  const usesClearing = row?.platform !== "woocommerce";
  if (!row || !row.post_to_accounts || !row.start_date || (usesClearing && !row.clearing_account_id)) return null;
  const methods = await tx.query<{ method: string; code: string | null; left_owing: boolean }>(
    `select m.method, a.code, m.left_owing from sales_platform_payment_methods m left join accounts a on a.id = m.account_id where m.connection_id = $1`,
    [connectionId],
  );
  const mapped = await tx.query<{ rate: string; code: string; code_rate: string }>(
    `select m.rate::text as rate, t.code, t.rate::text as code_rate
       from sales_platform_tax_codes m join tax_codes t on t.id = m.tax_code_id
      where m.connection_id = $1 order by m.rate`,
    [connectionId],
  );
  const settings = await getOrganisationSettings(tx);
  return {
    connectionId: row.id,
    platform: row.platform,
    storeDomain: row.store_domain,
    startDate: row.start_date,
    startInstant: startInstant(row.start_date),
    clearingAccountId: row.clearing_account_id,
    clearingAccountCode: row.clearing_code,
    payoutAccountCode: row.payout_code,
    feesAccountCode: row.fees_code,
    paymentMethods: new Map(methods.rows.map((entry) => [entry.method, { accountCode: entry.code, leftOwing: entry.left_owing }])),
    chargebacksAccountCode: row.chargebacks_code,
    reserveAccountCode: row.reserve_code,
    guestContactId: row.guest_contact_id,
    salesWhenSentAccountCode: row.platform === "shopify" ? row.when_sent_code : null,
    giftCardAccountCode: row.platform === "shopify" ? row.gift_card_code : null,
    baseCurrency: tx.baseCurrency,
    gstRegistered: settings.gstRegistered,
    gstRegistration: {
      registered: settings.gstRegistered,
      from: settings.gstRegisteredFrom,
      until: settings.gstRegisteredUntil,
      organisationName: settings.displayName,
      confirmed: settings.gstRegistrationConfirmedAt !== null,
    },
    foreignTrade: settings.foreignTrade,
    exportTaxCode: settings.exportTaxCode,
    untaxedTaxCode: row.untaxed_code,
    untaxedTaxRate: row.untaxed_rate,
    taxCodes: mapped.rows.map((entry) => ({ rate: entry.rate, code: entry.code, codeRate: entry.code_rate })),
    platformName: SALES_PLATFORM_LABELS[row.platform],
    salesAccountCode: row.sales_code!,
    shippingAccountCode: row.shipping_code!,
  };
}

// ---------------------------------------------------------------------------
// What each record became

type DocumentRow = {
  id: string;
  state: "open" | "done" | "cancelled";
  retry: boolean;
  contact_id: string | null;
  sales_order_id: string | null;
  invoice_id: string | null;
  customer_payment_id: string | null;
  sales_when_sent: boolean;
  /** Chosen with "Apply Sales when sent to orders already invoiced" (SWS13). */
  apply_when_sent: boolean;
};

type RecordKind = "order" | "refund" | "payout";

async function findDocument(tx: OrgTx, posting: Posting, kind: RecordKind, externalId: string): Promise<DocumentRow | null> {
  const result = await tx.query<DocumentRow>(
    `select id, state, retry, contact_id, sales_order_id, invoice_id, customer_payment_id, sales_when_sent, apply_when_sent from sales_platform_documents
      where platform = $1 and store_domain = $2 and record_kind = $3 and external_id = $4 for update`,
    [posting.platform, posting.storeDomain, kind, externalId],
  );
  return result.rows[0] ?? null;
}

type DocumentValues = Partial<{
  state: "open" | "done" | "cancelled";
  retry: boolean;
  name: string;
  order_external_id: string;
  contact_id: string;
  sales_order_id: string;
  invoice_id: string;
  customer_payment_id: string;
  credit_note_id: string;
  credit_note_refund_id: string;
  transfer_id: string;
  bank_transaction_id: string;
  receipt_bank_transaction_id: string;
  reserve_held_transfer_id: string;
  reserve_released_transfer_id: string;
  external_updated_at: string | null;
  sales_when_sent: boolean;
  apply_when_sent: boolean;
}>;

const DOCUMENT_COLUMNS = [
  "state",
  "retry",
  "name",
  "order_external_id",
  "contact_id",
  "sales_order_id",
  "invoice_id",
  "customer_payment_id",
  "credit_note_id",
  "credit_note_refund_id",
  "transfer_id",
  "bank_transaction_id",
  "receipt_bank_transaction_id",
  "reserve_held_transfer_id",
  "reserve_released_transfer_id",
  "external_updated_at",
  "sales_when_sent",
  "apply_when_sent",
] as const;

/** Records (or updates) what a Shopify record became. Columns not given keep their values. */
async function saveDocument(tx: OrgTx, posting: Posting, kind: RecordKind, externalId: string, values: DocumentValues): Promise<void> {
  const given = DOCUMENT_COLUMNS.filter((column) => values[column] !== undefined);
  const params: unknown[] = [posting.platform, posting.storeDomain, kind, externalId, posting.connectionId, values.state ?? "open"];
  const columns = given.filter((column) => column !== "state");
  for (const column of columns) params.push(values[column]);
  const placeholders = columns.map((_, index) => `$${index + 7}`);
  const updates = given.map((column) =>
    column === "external_updated_at"
      ? "external_updated_at = greatest(sales_platform_documents.external_updated_at, excluded.external_updated_at)"
      : `${column} = excluded.${column}`,
  );
  await tx.query(
    `insert into sales_platform_documents (platform, store_domain, record_kind, external_id, connection_id, state${columns.map((c) => `, ${c}`).join("")})
     values ($1, $2, $3, $4, $5, $6${placeholders.map((p) => `, ${p}`).join("")})
     on conflict (platform, store_domain, record_kind, external_id) do update
        set connection_id = excluded.connection_id, ${[...updates, "updated_at = now()"].join(", ")}`,
    params,
  );
}

// ---------------------------------------------------------------------------
// Helpers

type Attempt<T> = { ok: true; value: T } | { ok: false; error: Error };

/**
 * Runs one step in a savepoint: a refusal from Tohyee's own rules (a locked
 * period, not enough stock, an archived contact...) undoes just that step
 * and is reported, so what came before it stays (SPC17, SPC21).
 */
async function attempt<T>(tx: OrgTx, work: () => Promise<T>): Promise<Attempt<T>> {
  await tx.query("savepoint sales_platform_step");
  try {
    const value = await work();
    await tx.query("release savepoint sales_platform_step");
    return { ok: true, value };
  } catch (error) {
    await tx.query("rollback to savepoint sales_platform_step");
    await tx.query("release savepoint sales_platform_step");
    if (error instanceof HttpError || typeof (error as { code?: unknown }).code === "string") return { ok: false, error: error as Error };
    throw error;
  }
}

/** SPF2: a plain note when a document's stock moved on a later day than the document, or null. */
async function stockMovedLater(tx: OrgTx, sourceType: "invoice" | "credit_note", sourceId: string, date: string): Promise<string | null> {
  const found = await tx.query<{ item_code: string; movement_date: string }>(
    `select distinct item_code, movement_date::text from inventory_movements
      where source_type = $1 and source_id = $2 and movement_date > $3::date order by movement_date, item_code`,
    [sourceType, sourceId, date],
  );
  if (found.rows.length === 0) return null;
  const moved = found.rows.map((row) => `${row.item_code} on ${formatDate(row.movement_date)}`).join(", ");
  const what = sourceType === "invoice" ? "invoice" : "credit note";
  return `its stock moved on a later day than the ${what} (${moved}), because stock can't be backdated and there were already stock movements on that day. The cost of sales is on that day too.`;
}

/** An idempotency key for a document made from a platform record: the same record always gives the same key. */
function keyFor(posting: Posting, kind: string, externalId: string, step: string): string {
  return `sp:${posting.storeDomain}:${kind}:${externalId}:${step}`.slice(0, 120);
}

async function log(tx: OrgTx, context: PostingContext, entry: Omit<LogInput, "source">): Promise<boolean> {
  return writeLog(tx, context.posting.connectionId, { source: context.source, ...entry });
}

async function refused(tx: OrgTx, context: PostingContext, kind: RecordKind, externalId: string, message: string): Promise<void> {
  if (await log(tx, context, { action: "failed", recordKind: kind, externalId, message })) context.counts.failed += 1;
}

const platformLabel = (posting: Posting) => SALES_PLATFORM_LABELS[posting.platform];

/** The items linked to the order's variants (SPC17). */
async function linkedItems(tx: OrgTx, posting: Posting, variantIds: string[]): Promise<Map<string, LinkedItem>> {
  if (variantIds.length === 0) return new Map();
  if (posting.platform === "woocommerce") {
    // WooCommerce lines carry their SKU in place of a variant: the active item with that code.
    const found = await tx.query<{ code: string; id: string; item_type: string; income_code: string | null }>(
      `select i.code, i.id, i.item_type, a.code as income_code from items i left join accounts a on a.id = i.income_account_id
        where i.is_active and lower(i.code) = any($1::text[])`,
      [variantIds.map((sku) => sku.toLowerCase())],
    );
    const byCode = new Map(found.rows.map((row) => [row.code.toLowerCase(), row]));
    const items = new Map<string, LinkedItem>();
    for (const sku of variantIds) {
      const row = byCode.get(sku.toLowerCase());
      if (row) items.set(sku, { id: row.id, code: row.code, itemType: row.item_type, incomeAccountCode: row.income_code });
    }
    return items;
  }
  const result = await tx.query<{ external_id: string; id: string; code: string; item_type: string; income_code: string | null; gift_card: boolean }>(
    `select m.external_id, i.id, i.code, i.item_type, a.code as income_code,
            exists (select 1 from sales_platform_gift_card_items g where g.connection_id = m.connection_id and g.item_id = i.id) as gift_card
       from sales_platform_mappings m
       join items i on i.id = m.item_id
       left join accounts a on a.id = i.income_account_id
      where m.connection_id = $1 and m.record_kind = 'product_variant' and m.external_id = any($2::text[])`,
    [posting.connectionId, variantIds],
  );
  return new Map(
    result.rows.map((row) => [row.external_id, { id: row.id, code: row.code, itemType: row.item_type, incomeAccountCode: row.income_code, giftCard: row.gift_card }]),
  );
}

async function contactIsOverseas(tx: OrgTx, contactId: string): Promise<boolean> {
  const result = await tx.query<{ billing_country: string; delivery_country: string | null }>(
    "select billing_country, delivery_country from contacts where id = $1",
    [contactId],
  );
  const row = result.rows[0];
  return isOverseas(row ? { billingCountry: row.billing_country, deliveryCountry: row.delivery_country } : null);
}

const errorText = (error: Error) => error.message.replace(/\s+$/, "");

// ---------------------------------------------------------------------------
// Orders and refunds (SPC11-SPC14, SPC16-SPC18, SPC20, SPC21, SPC23)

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
async function paymentTarget(tx: OrgTx, posting: Posting, order: PlatformOrder): Promise<PaymentTarget> {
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
    return { ok: false, message: `Choose where ${method.id}${method.title ? ` (${method.title})` : ""} payments go in the ${platformLabel(posting)} settings.` };
  }
  // Only Shopify Payments payouts clear the Shopify clearing account (SPC45): another gateway's money there would never clear.
  if (posting.platform === "shopify" && mapped.accountCode !== null && mapped.accountCode === posting.clearingAccountCode) {
    return { ok: false, message: `${method.id} payments are set to go into ${mapped.accountCode}, the Shopify clearing account, which only Shopify Payments payouts clear. Choose where ${method.id} payments go in the Shopify settings.` };
  }
  return { ok: true, accountCode: mapped.accountCode, leftOwing: mapped.leftOwing };
}

/** Where a refund is paid back from: the account the order's payment went into, whatever the settings say now (SPC46); else as a new payment would go. */
async function refundSource(tx: OrgTx, posting: Posting, order: PlatformOrder, paymentId: string | null): Promise<PaymentTarget> {
  if (paymentId !== null) {
    const found = await tx.query<{ code: string }>("select a.code from customer_payments p join accounts a on a.id = p.bank_account_id where p.id = $1", [paymentId]);
    if (found.rows[0]) return { ok: true, accountCode: found.rows[0].code, leftOwing: false };
  }
  return paymentTarget(tx, posting, order);
}

/** WooCommerce statuses of an order that's been placed and is waiting to be paid by bank transfer or similar (WC4). */
const PLACED = ["ON_HOLD", "PROCESSING", "COMPLETED", "PAID"];

/**
 * Brings one order in, as far as it can go: the approved sales order, then
 * (paid) the invoice and its payment into the clearing account, then each
 * refund as a credit note refunded from the clearing account; or cancels
 * the sales order when Shopify cancelled it before it was paid. Safe to run
 * any number of times for the same order.
 */
export async function postOrder(tx: OrgTx, context: PostingContext, order: PlatformOrder): Promise<void> {
  const posting = context.posting;
  const shop = platformLabel(posting);
  const kind = "order";
  const id = order.externalId;
  let doc = await findDocument(tx, posting, kind, id);
  const paid = order.financialStatus !== null && PAID_STATUSES.includes(order.financialStatus);

  // Something stopped it on Tohyee's side: tried again next sync (SPC17, SPC21).
  const wait = async (message: string, action: "failed" | "waiting" = "failed") => {
    await saveDocument(tx, posting, kind, id, { name: order.name, retry: true, ...(doc ? {} : { state: "open" }) });
    if (await log(tx, context, { action, recordKind: kind, externalId: id, message: `${message} It's tried again at the next sync.` })) {
      if (action === "failed") context.counts.failed += 1;
      else context.counts.waiting = (context.counts.waiting ?? 0) + 1;
    }
  };
  // Nothing more will happen to it unless Shopify changes it: it no longer holds a retry place.
  const settle = async () => {
    if (doc?.retry) await saveDocument(tx, posting, kind, id, { retry: false });
  };

  // Refused because of what the order is: tried again only if Shopify changes it.
  const refuse = async (message: string) => {
    await settle();
    await refused(tx, context, kind, id, message);
  };

  if (!doc || doc.sales_order_id === null) {
    if (Date.parse(order.processedAt) < Date.parse(posting.startInstant)) {
      await settle();
      await log(tx, context, {
        action: "skipped",
        recordKind: kind,
        externalId: id,
        message: `${order.name} was processed before the start date (${posting.startDate}), so it isn't brought in.`,
      });
      return;
    }
    if (order.cancelledAt && !paid) {
      await settle();
      await log(tx, context, {
        action: "skipped",
        recordKind: kind,
        externalId: id,
        message: `${order.name} was cancelled in ${shop} before it was paid or brought in, so there's nothing to post.`,
      });
      return;
    }
    // SPC49: a free order (a giveaway, a remake) charges nothing, so there's no sales order or invoice to make.
    if (isZero(dec(order.total)) && order.refunds.length === 0) {
      await settle();
      await log(tx, context, {
        action: "skipped",
        recordKind: kind,
        externalId: id,
        message: `${order.name} comes to 0.00 ${order.currency}, so there's nothing to post. It's brought in if ${shop} later adds a charge to it.`,
      });
      return;
    }
    // GSR3: registration not confirmed: the order waits rather than Tohyee guessing its GST.
    const gstWait = gstWaitReason(posting, localDate(order.processedAt));
    if (gstWait) {
      await wait(`${order.name} waits: ${gstWait}`, "waiting");
      return;
    }
    let contactId: string | null;
    let overseas: boolean;
    if (!order.customer) {
      // A guest checkout goes to the contact chosen for them; whether it's an export comes from the order itself.
      if (!posting.guestContactId) {
        await refuse(`${order.name} has no ${shop} customer (a guest checkout). Choose a contact for guest checkouts in the connection's settings to bring it in.`);
        return;
      }
      contactId = posting.guestContactId;
      overseas = order.billingCountry !== null && isOverseas({ billingCountry: order.billingCountry, deliveryCountry: null });
    } else {
      const customer: PlatformCustomer = { ...order.customer, country: order.customer.country ?? order.billingCountry };
      contactId = await context.contactFor(customer);
      if (!contactId) {
        await wait(`${order.name}'s customer couldn't be linked to a contact (see the customer's line in this log), so the order waits.`, "waiting");
        return;
      }
      overseas = await contactIsOverseas(tx, contactId);
    }
    const items = await linkedItems(tx, posting, order.lines.flatMap((line) => (line.variantId ? [line.variantId] : [])));
    // A stock item the variant isn't linked to yet would sell without moving stock: wait for the product sync to link it.
    for (const line of order.lines) {
      if (!line.sku || (line.variantId && items.has(line.variantId))) continue;
      const stock = await tx.query<{ code: string }>("select code from items where lower(code) = lower($1) and item_type = 'stock' limit 1", [line.sku]);
      if (stock.rows[0]) {
        await wait(`${order.name} sells ${line.name} (SKU ${line.sku}), which isn't linked to stock item ${stock.rows[0].code} yet, so the order waits for the product sync.`, "waiting");
        return;
      }
    }
    const plan = planOrder(order, posting, items, overseas);
    if (!plan.ok) {
      await refuse(plan.reason);
      return;
    }
    // Sales when sent (SWS1): what's to be sent is held in Income in advance until it is.
    const heldAccount = posting.salesWhenSentAccountCode;
    const holding = heldAccount ? holdLines(plan.lines, plan.rates, plan.amountsMode, heldAccount) : null;
    const soLines = holding ? holding.lines : plan.lines.map((line) => ({ ...line, source: undefined }));
    const made = await attempt(tx, async () => {
      const { salesOrder } = await createSalesOrder(tx, {
        source: SOURCE,
        idempotencyKey: keyFor(posting, "order", id, "so"),
        contactId,
        orderDate: localDate(order.processedAt),
        reference: order.name,
        memo: `${shop} order ${order.name}`,
        amountsMode: plan.amountsMode,
        lines: soLines,
      });
      const approved = await approveSalesOrder(tx, salesOrder.id, { source: SOURCE, idempotencyKey: keyFor(posting, "order", id, "so-approve") });
      if (holding && heldAccount && holding.held.length > 0) await saveHeld(tx, posting.connectionId, id, heldAccount, holding.held);
      return approved.salesOrder;
    });
    if (!made.ok) {
      await wait(`${order.name} couldn't be added as a sales order: ${errorText(made.error)}`);
      return;
    }
    await saveDocument(tx, posting, kind, id, {
      state: "open",
      retry: false,
      name: order.name,
      contact_id: contactId,
      sales_order_id: made.value.id,
      external_updated_at: order.updatedAt,
      ...(holding && holding.held.length > 0 ? { sales_when_sent: true } : {}),
    });
    context.counts.posted = (context.counts.posted ?? 0) + 1;
    await log(tx, context, {
      action: "posted",
      recordKind: kind,
      externalId: id,
      contactId,
      documentType: "sales_order",
      documentId: made.value.id,
      message: [
        `Added approved sales order ${made.value.soNumber} for ${order.name} (${money(made.value.total)}).`,
        ...(holding && holding.held.length > 0 ? [`What's to be sent is held in ${heldAccount} until Shopify marks it sent.`] : []),
        ...plan.notes,
      ].join(" "),
    });
    doc = await findDocument(tx, posting, kind, id);
  }
  if (!doc || doc.sales_order_id === null || doc.contact_id === null) return;
  if (doc.state === "cancelled") return;

  // Cancelled before it was paid (SPC20).
  if (doc.invoice_id === null && order.cancelledAt && !paid) {
    const cancelled = await attempt(tx, () =>
      cancelSalesOrder(tx, doc!.sales_order_id, { source: SOURCE, idempotencyKey: keyFor(posting, "order", id, "so-cancel") }),
    );
    if (!cancelled.ok) {
      await wait(`${order.name} was cancelled in ${shop}, but its sales order couldn't be cancelled: ${errorText(cancelled.error)}`);
      return;
    }
    await saveDocument(tx, posting, kind, id, { state: "cancelled", retry: false, external_updated_at: order.updatedAt });
    if (doc.sales_when_sent) await closeHeld(tx, posting.connectionId, id);
    await log(tx, context, {
      action: "cancelled",
      recordKind: kind,
      externalId: id,
      documentType: "sales_order",
      documentId: doc.sales_order_id,
      message: `${order.name} was cancelled in ${shop} before it was paid, so sales order ${cancelled.value.salesOrder.soNumber} was cancelled.`,
    });
    return;
  }

  // A WooCommerce order left owing and cancelled before it was paid (WC7): the invoice is voided if nothing's paid against it.
  if (doc.invoice_id !== null && doc.customer_payment_id === null && order.cancelledAt && !paid) {
    const invoice = await getInvoice(tx, doc.invoice_id);
    if (invoice.status === "voided") return;
    if (cmp(dec(invoice.amountDue ?? "0"), dec(invoice.total)) !== 0) {
      await refuse(`${order.name} was cancelled in ${shop}, but ${invoice.invoiceNumber} has payments or credit against it; deal with it in Tohyee.`);
      return;
    }
    const voided = await attempt(tx, () =>
      voidInvoice(tx, doc!.invoice_id, { source: SOURCE, idempotencyKey: keyFor(posting, "order", id, "invoice-void"), voidDate: localDate(order.cancelledAt!) }),
    );
    if (!voided.ok) {
      await wait(`${order.name} was cancelled in ${shop}, but ${invoice.invoiceNumber} couldn't be voided: ${errorText(voided.error)}`);
      return;
    }
    await saveDocument(tx, posting, kind, id, { state: "cancelled", retry: false, external_updated_at: order.updatedAt });
    await log(tx, context, {
      action: "cancelled",
      recordKind: kind,
      externalId: id,
      documentType: "invoice",
      documentId: doc.invoice_id,
      message: `${order.name} was cancelled in ${shop} before it was paid, so ${invoice.invoiceNumber} was voided.`,
    });
    return;
  }

  // Invoiced from the sales order: paid, with the payment into the clearing account or the payment method's account
  // (SPC11-SPC13, SPC16, SPC17, WC2, WC3, WC6), or placed and left owing (WC4).
  let justInvoiced = false;
  if (doc.invoice_id === null) {
    const target = await paymentTarget(tx, posting, order);
    if (!target.ok) {
      if (target.refuse) await refuse(target.message);
      else if (paid || PLACED.includes(order.financialStatus ?? "")) await wait(`${target.message}`, "waiting");
      return;
    }
    const owing = target.leftOwing && PLACED.includes(order.financialStatus ?? "");
    if (!paid && !owing) {
      const status = (order.financialStatus ?? "unknown").toLowerCase().replace(/_/g, " ");
      if (await log(tx, context, { action: "waiting", recordKind: kind, externalId: id, message: `${order.name} isn't paid yet (${shop} says ${status}), so it isn't invoiced.` })) {
        context.counts.waiting = (context.counts.waiting ?? 0) + 1;
      }
      if (doc.retry) await saveDocument(tx, posting, kind, id, { retry: false });
      return;
    }
    const payments = orderPayments(order);
    if (!owing && payments.giftCard && !posting.giftCardAccountCode) {
      await refuse(`${order.name} was paid (at least partly) with a gift card; choose where gift cards are held in the Shopify settings to bring it in.`);
      return;
    }
    const cardGst = giftCardGst(posting, orderAmountsMode(posting, order));
    if (!owing && payments.giftCard && !cardGst.ok) {
      await refuse(`${order.name} was paid with a gift card, but ${cardGst.message}`);
      return;
    }
    if (!owing && cmp(payments.amount, dec(order.total)) !== 0) {
      await refuse(`${order.name}'s payments come to ${money(payments.amount)} but its total is ${money(order.total)}, so it isn't invoiced.`);
      return;
    }
    const salesOrder = await tx.query<{ total: string; order_date: string }>("select total::text, order_date::text from sales_orders where id = $1", [
      doc.sales_order_id,
    ]);
    if (cmp(dec(salesOrder.rows[0].total), dec(order.total)) !== 0) {
      await refuse(
        `${order.name}'s total in ${shop} is now ${money(order.total)} but its sales order is ${money(salesOrder.rows[0].total)} (edited orders aren't supported yet), so it isn't invoiced.`,
      );
      return;
    }
    // Left owing: invoiced on the order's date, nothing paid (WC4). Paid: on the day it was paid.
    let invoiceDate = localDate(owing ? order.processedAt : (payments.lastAt ?? order.processedAt));
    if (invoiceDate < salesOrder.rows[0].order_date) invoiceDate = salesOrder.rows[0].order_date;
    const invoiced = await attempt(tx, async () => {
      const { invoice } = await invoiceSalesOrder(tx, doc!.sales_order_id, {
        source: SOURCE,
        idempotencyKey: keyFor(posting, "order", id, "invoice"),
        invoiceDate,
        dueDate: invoiceDate,
      });
      // SPF2: the invoice keeps the day it was paid; stock that can't be backdated moves on the earliest day allowed.
      const approved = await approveInvoice(tx, invoice.id, { source: SOURCE, idempotencyKey: keyFor(posting, "order", id, "invoice-approve") }, { stockOnEarliestDate: true });
      if (owing) return { invoice: approved.invoice, payment: null, fromCards: null };
      // GC2: what a gift card paid comes out of what's held for gift cards, as credit applied to the invoice; the rest is a payment.
      const fromCards = payments.giftCardAmount;
      if (isPositive(fromCards)) {
        await redeemGiftCards(tx, posting, {
          order,
          id,
          invoiceId: invoice.id,
          contactId: doc!.contact_id!,
          date: invoiceDate,
          amount: fromCards,
          amountsMode: invoice.amountsMode,
          taxCode: cardGst.ok ? cardGst.tax.code : null,
        });
      }
      const rest = sub(dec(order.total), fromCards);
      const cards = isPositive(fromCards) ? `${money(fromCards)} out of ${posting.giftCardAccountCode}` : null;
      if (!isPositive(rest)) return { invoice: approved.invoice, payment: null, fromCards: cards };
      const { payment } = await recordPayment(tx, invoice.id, {
        source: SOURCE,
        idempotencyKey: keyFor(posting, "order", id, "payment"),
        paymentDate: invoiceDate,
        amount: money(rest),
        bankAccountCode: target.accountCode!,
        reference: `${shop} ${order.name}`,
      });
      return { invoice: approved.invoice, payment, fromCards: cards };
    });
    if (!invoiced.ok) {
      await wait(`${order.name} couldn't be invoiced: ${errorText(invoiced.error)}`);
      return;
    }
    await saveDocument(tx, posting, kind, id, {
      state: "done",
      retry: false,
      invoice_id: invoiced.value.invoice.id,
      ...(invoiced.value.payment ? { customer_payment_id: invoiced.value.payment.id } : {}),
      external_updated_at: order.updatedAt,
    });
    context.counts.posted = (context.counts.posted ?? 0) + 1;
    await log(tx, context, {
      action: "posted",
      recordKind: kind,
      externalId: id,
      contactId: doc.contact_id,
      documentType: "invoice",
      documentId: invoiced.value.invoice.id,
      message: invoiced.value.payment
        ? `Invoiced ${order.name} as ${invoiced.value.invoice.invoiceNumber} (${money(invoiced.value.invoice.total)}) and recorded its payment into ${target.accountCode} on ${invoiceDate}${invoiced.value.fromCards ? `, with ${invoiced.value.fromCards} paid by gift card` : ""}.`
        : invoiced.value.fromCards
          ? `Invoiced ${order.name} as ${invoiced.value.invoice.invoiceNumber} (${money(invoiced.value.invoice.total)}) on ${invoiceDate}, paid with a gift card (${invoiced.value.fromCards}).`
          : `Invoiced ${order.name} as ${invoiced.value.invoice.invoiceNumber} (${money(invoiced.value.invoice.total)}) on ${invoiceDate}, left owing for the bank feed to match.`,
    });
    const later = await stockMovedLater(tx, "invoice", invoiced.value.invoice.id, invoiceDate);
    if (later) await log(tx, context, { action: "posted", recordKind: kind, externalId: id, documentType: "invoice", documentId: invoiced.value.invoice.id, message: `${order.name}: ${later}` });
    doc = await findDocument(tx, posting, kind, id);
    if (!doc || doc.invoice_id === null) return;
    justInvoiced = true;
  }

  // SPC56-SPC57: changed in the shop after it was invoiced (an item added, a further payment taken).
  // Said in the log with its figures; an invoice a person enters with the order's reference covers it.
  let addedUnposted = false;
  if (!justInvoiced && !order.cancelledAt) {
    const cover = await orderCover(tx, { invoiceId: doc.invoice_id, order });
    const lastLine = (
      await tx.query<{ action: string; message: string }>(
        "select action, message from sales_platform_sync_log where connection_id = $1 and record_kind = 'order' and external_id = $2 order by id desc limit 1",
        [posting.connectionId, id],
      )
    ).rows[0];
    if (cover && isPositive(cover.added)) {
      addedUnposted = true;
      await refused(tx, context, kind, id, addedChargeMessage(order, cover, shop, localDate));
    } else if (cover && lastLine?.action === "failed" && isAddedChargeMessage(lastLine.message)) {
      await log(tx, context, { action: "kept", recordKind: kind, externalId: id, contactId: doc.contact_id, documentType: "invoice", documentId: doc.invoice_id, message: coveredMessage(order, cover, shop) });
    }
  }

  // Sales when sent for an order invoiced without it (SWS12-SWS14): its sales order was made
  // before Sales when sent was on, or it was chosen with "Apply to orders already invoiced".
  // Not while a charge added in the shop is missing from the books (SPC58): what's held is worked
  // out from the shop's lines, and would be more than was invoiced.
  const heldAccountNow = posting.salesWhenSentAccountCode;
  if (!doc.sales_when_sent && (justInvoiced || doc.apply_when_sent) && !addedUnposted) {
    if (!heldAccountNow) {
      if (doc.apply_when_sent) await saveDocument(tx, posting, kind, id, { apply_when_sent: false });
    } else {
      const docNow = doc;
      const overseasNow = await contactIsOverseas(tx, docNow.contact_id!);
      const itemsNow = await linkedItems(tx, posting, order.lines.flatMap((line) => (line.variantId ? [line.variantId] : [])));
      const planNow = planOrder(order, posting, itemsNow, overseasNow);
      const invoiceRow = (
        await tx.query<{ invoice_date: string; invoice_number: string }>("select invoice_date::text, invoice_number from sales_invoices where id = $1", [docNow.invoice_id])
      ).rows[0];
      const heldNow = planNow.ok
        ? await attempt(tx, () =>
            holdAfterInvoicing(tx, {
              connectionId: posting.connectionId,
              order,
              invoiceDate: invoiceRow.invoice_date,
              invoiceNumber: invoiceRow.invoice_number,
              heldAccountCode: heldAccountNow,
              lines: planNow.lines,
              rates: planNow.rates,
              amountsMode: planNow.amountsMode,
              key: keyFor(posting, "order", id, "hold-after"),
            }),
          )
        : null;
      if (heldNow && !heldNow.ok) {
        await wait(`${order.name} couldn't be held until it's sent: ${errorText(heldNow.error)}`);
        return;
      }
      const result = heldNow?.ok ? heldNow.value : null;
      await saveDocument(tx, posting, kind, id, { apply_when_sent: false, ...(result ? { sales_when_sent: true } : {}) });
      if (result || docNow.apply_when_sent || !planNow.ok) await log(tx, context, {
        action: "posted",
        recordKind: kind,
        externalId: id,
        contactId: docNow.contact_id,
        documentType: "invoice",
        documentId: docNow.invoice_id,
        message: result
          ? `${order.name} (${invoiceRow.invoice_number}) is now under Sales when sent: ${money(result.held)} still to be sent moved from sales to ${heldAccountNow}. The invoice and its payment are unchanged.`
          : planNow.ok
            ? `${order.name} (${invoiceRow.invoice_number}) has everything sent already, so nothing is held.`
            : `${order.name} (${invoiceRow.invoice_number}) couldn't be put under Sales when sent: ${planNow.reason}`,
      });
      doc = (await findDocument(tx, posting, kind, id))!;
    }
  }

  // Sales when sent (SWS2-SWS8): what Shopify has sent, up to `upTo`, moves out of Income in advance.
  const heldOrder = doc.sales_when_sent;
  const invoiceId = doc.invoice_id;
  const countWhatWasSent = async (upTo: string | null): Promise<boolean> => {
    if (!heldOrder) return true;
    const invoiceDate = (await tx.query<{ d: string }>("select invoice_date::text as d from sales_invoices where id = $1", [invoiceId])).rows[0].d;
    const counted = await attempt(tx, () => countSent(tx, { connectionId: posting.connectionId, storeDomain: posting.storeDomain, order, invoiceDate, upTo }));
    if (!counted.ok) {
      await wait(`What ${order.name} has sent couldn't be counted as sales yet: ${errorText(counted.error)}`);
      return false;
    }
    if (counted.value.counted > 0) {
      context.counts.posted = (context.counts.posted ?? 0) + 1;
      await log(tx, context, {
        action: "posted",
        recordKind: kind,
        externalId: id,
        contactId: doc!.contact_id,
        message: `Counted what ${order.name} sent as sales (${counted.value.counted} ${counted.value.counted === 1 ? "fulfilment" : "fulfilments"}), out of Income in advance.`,
      });
    }
    // SPF13: a counted shipment Shopify cancelled, reversed.
    for (const message of counted.value.reversed) {
      context.counts.posted = (context.counts.posted ?? 0) + 1;
      await log(tx, context, { action: "posted", recordKind: kind, externalId: id, contactId: doc!.contact_id, message });
    }
    return true;
  };

  // Refunds (SPC14, WC5): paid back from where the payment went; an invoice left owing is credited instead.
  let failedRefund = false;
  const refundTarget = order.refunds.length > 0 ? await refundSource(tx, posting, order, doc.customer_payment_id) : null;
  const owingInvoice = doc.customer_payment_id === null;
  const overseas = await contactIsOverseas(tx, doc.contact_id!);
  const items = await linkedItems(tx, posting, order.lines.flatMap((line) => (line.variantId ? [line.variantId] : [])));
  for (const refund of order.refunds) {
    // SPC59-SPC60: one kept with no credit note may have been read before its money went back, so it's looked at again.
    const earlier = await findDocument(tx, posting, "refund", refund.externalId);
    if (earlier && (await refundHasCreditNote(tx, earlier.id))) continue;
    // What was sent before the refund counts first, so the refund comes out of what was still held then (SWS5).
    if (!(await countWhatWasSent(refund.processedAt ?? refund.createdAt))) return;
    const held = heldOrder ? await refundHeld(tx, posting.connectionId, id) : null;
    const plan = planRefund(order, refund, posting, items, overseas, held);
    if (plan.ok === "pending") {
      failedRefund = true;
      if (await log(tx, context, { action: "waiting", recordKind: "refund", externalId: refund.externalId, message: `${plan.reason} It's read again at the next sync.` })) {
        context.counts.waiting = (context.counts.waiting ?? 0) + 1;
      }
      continue;
    }
    if (plan.ok === "nothing") {
      if (earlier) continue;
      await saveDocument(tx, posting, "refund", refund.externalId, { state: "done", order_external_id: id, name: order.name });
      await log(tx, context, { action: "skipped", recordKind: "refund", externalId: refund.externalId, message: plan.reason });
      continue;
    }
    if (!plan.ok) {
      await refused(tx, context, "refund", refund.externalId, plan.reason);
      continue;
    }
    const byHand =
      earlier && doc.invoice_id
        ? ((await refundEnteredByHand(tx, { invoiceId: doc.invoice_id, total: plan.total })) ??
          (refundTarget?.ok && refundTarget.accountCode ? await refundPaidByHand(tx, { invoiceId: doc.invoice_id, accountCode: refundTarget.accountCode, refunded: plan.refunded }) : null))
        : null;
    if (byHand) {
      await log(tx, context, { action: "skipped", recordKind: "refund", externalId: refund.externalId, message: enteredByHandMessage(order, plan.refunded, byHand) });
      continue;
    }
    if (!owingInvoice && (!refundTarget?.ok || !refundTarget.accountCode)) {
      failedRefund = true;
      await log(tx, context, {
        action: "failed",
        recordKind: "refund",
        externalId: refund.externalId,
        message: `${order.name}'s refund of ${plan.refunded} waits: ${refundTarget && !refundTarget.ok ? refundTarget.message : "there's no account it was paid from."} It's tried again at the next sync.`,
      });
      continue;
    }
    const invoice = await tx.query<{ invoice_date: string; amounts_mode: string }>("select invoice_date::text, amounts_mode from sales_invoices where id = $1", [
      doc.invoice_id,
    ]);
    const date = plan.date < invoice.rows[0].invoice_date ? invoice.rows[0].invoice_date : plan.date;
    const credited = await attempt(tx, async () => {
      const { creditNote } = await createCreditNote(tx, {
        source: SOURCE,
        idempotencyKey: keyFor(posting, "refund", refund.externalId, "credit-note"),
        contactId: doc!.contact_id,
        creditNoteDate: date,
        reference: `${order.name} refund`,
        amountsMode: invoice.rows[0].amounts_mode,
        lines: plan.lines,
        returnInvoiceId: doc!.invoice_id,
      });
      const approved = await approveCreditNote(
        tx,
        creditNote.id,
        { source: SOURCE, idempotencyKey: keyFor(posting, "refund", refund.externalId, "approve") },
        { stockOnEarliestDate: true },
      );
      // SPF18: what was sent of a line held from the start, refunded and restocked, comes back against what was sent.
      await restockSent(tx, { connectionId: posting.connectionId, storeDomain: posting.storeDomain, order, refundId: refund.externalId, date, lines: plan.restockSent });
      await takeRefundFromHeld(tx, {
        connectionId: posting.connectionId,
        order,
        refundId: refund.externalId,
        date,
        key: keyFor(posting, "refund", refund.externalId, "held"),
        uses: plan.held,
        lines: plan.lines,
        rates: plan.rates,
        amountsMode: plan.amountsMode,
      });
      if (owingInvoice) {
        // Left owing (WC5): the credit reduces what's still owed; anything more is left as credit to deal with.
        const due = dec((await getInvoice(tx, doc!.invoice_id)).amountDue ?? "0");
        const applied = cmp(due, dec(plan.total)) < 0 ? due : dec(plan.total);
        if (isPositive(applied)) {
          await applyCreditNote(tx, creditNote.id, {
            source: SOURCE,
            idempotencyKey: keyFor(posting, "refund", refund.externalId, "apply"),
            applicationDate: date,
            applications: [{ invoiceId: doc!.invoice_id, amount: money(applied) }],
          });
        }
        return { creditNote: approved.creditNote, refund: null, applied: money(applied) };
      }
      const { refund: paidBack } = await refundCreditNote(tx, creditNote.id, {
        source: SOURCE,
        idempotencyKey: keyFor(posting, "refund", refund.externalId, "refund"),
        refundDate: date,
        amount: plan.total,
        bankAccountCode: refundTarget?.ok ? refundTarget.accountCode! : "",
        reference: `${shop} ${order.name} refund`,
      });
      return { creditNote: approved.creditNote, refund: paidBack, applied: null };
    });
    if (!credited.ok) {
      failedRefund = true;
      await log(tx, context, {
        action: "failed",
        recordKind: "refund",
        externalId: refund.externalId,
        message: `${order.name}'s refund of ${plan.refunded} couldn't be posted: ${errorText(credited.error)} It's tried again at the next sync.`,
      });
      continue;
    }
    await saveDocument(tx, posting, "refund", refund.externalId, {
      state: "done",
      order_external_id: id,
      name: order.name,
      contact_id: doc.contact_id!,
      credit_note_id: credited.value.creditNote.id,
      ...(credited.value.refund ? { credit_note_refund_id: credited.value.refund.id } : {}),
    });
    context.counts.posted = (context.counts.posted ?? 0) + 1;
    await log(tx, context, {
      action: "posted",
      recordKind: "refund",
      externalId: refund.externalId,
      contactId: doc.contact_id,
      documentType: "credit_note",
      documentId: credited.value.creditNote.id,
      message: credited.value.refund
        ? `Credited ${order.name}'s refund as ${credited.value.creditNote.creditNoteNumber} (${money(credited.value.creditNote.total)}) and paid it from ${refundTarget?.ok ? refundTarget.accountCode : ""} on ${date}.`
        : `Credited ${order.name}'s refund as ${credited.value.creditNote.creditNoteNumber} (${money(credited.value.creditNote.total)}) against what's owed (${credited.value.applied} applied${
            cmp(dec(credited.value.applied ?? "0"), dec(credited.value.creditNote.total)) < 0 ? "; the rest is left as credit to refund by hand" : ""
          }).`,
    });
    const restockedLater = await stockMovedLater(tx, "credit_note", credited.value.creditNote.id, date);
    if (restockedLater) {
      await log(tx, context, { action: "posted", recordKind: "refund", externalId: refund.externalId, documentType: "credit_note", documentId: credited.value.creditNote.id, message: `${order.name}'s refund: ${restockedLater}` });
    }
  }
  if (!(await countWhatWasSent(null))) return;
  await saveDocument(tx, posting, kind, id, { retry: failedRefund, external_updated_at: order.updatedAt });
}

// ---------------------------------------------------------------------------
// Payouts (SPC15)

/** The contact spend money for Shopify's fees is with: "Shopify", added if there isn't one. */
async function platformContact(tx: OrgTx, posting: Posting): Promise<string> {
  const name = platformLabel(posting);
  const found = await tx.query<{ id: string }>("select id from contacts where not is_archived and lower(name) = lower($1) order by id limit 1", [name]);
  if (found.rows[0]) return found.rows[0].id;
  const { contact } = await createContact(tx, {
    idempotencyKey: `sp-${posting.platform}-contact-${posting.storeDomain}`.slice(0, 120),
    source: SOURCE,
    name,
    isSupplier: true,
  });
  return contact.id;
}

/** "refused": its data can't be posted (logged; record it by hand). "failed": stopped on Tohyee's side, tried again. */
export type PayoutOutcome = "posted" | "done" | "waiting" | "refused" | "failed";

/**
 * Posts a paid payout: a transfer from the clearing account to the bank for
 * its net (a withdrawal: from the bank into the clearing account, SPC40),
 * and spend money from the clearing account for the fees and adjustments
 * (no GST). "done" means there's nothing more to do with it.
 */
export async function postPayout(tx: OrgTx, context: PostingContext, payout: PlatformPayout): Promise<PayoutOutcome> {
  const given = context.posting;
  const id = payout.externalId;
  // Only Shopify pays out, through its clearing account. An account not set is fixed on Tohyee's side: logged and tried again (SPC41).
  const missingAccounts = [
    ...(!given.clearingAccountId || !given.clearingAccountCode ? ["clearing"] : []),
    ...(!given.payoutAccountCode ? ["payouts arrive in"] : []),
    ...(!given.feesAccountCode ? ["fees"] : []),
  ];
  if (await findDocument(tx, given, "payout", id)) return "done";
  if (Date.parse(payout.issuedAt) < Date.parse(given.startInstant)) return "done";
  if (missingAccounts.length > 0) {
    await refused(
      tx,
      context,
      "payout",
      id,
      `Payout ${id} can't be posted: no ${missingAccounts.join(", ")} account is chosen. Choose it in the ${platformLabel(given)} settings; the payout is tried again at the next sync.`,
    );
    return "failed";
  }
  const posting = {
    ...given,
    clearingAccountId: given.clearingAccountId!,
    clearingAccountCode: given.clearingAccountCode!,
    payoutAccountCode: given.payoutAccountCode!,
    feesAccountCode: given.feesAccountCode!,
  };
  if (payout.status === "CANCELED" || payout.status === "FAILED") {
    await log(tx, context, { action: "skipped", recordKind: "payout", externalId: id, message: `Payout ${id} ${payout.status === "FAILED" ? "failed" : "was cancelled"} in ${platformLabel(posting)}, so there's nothing to post.` });
    return "done";
  }
  if (payout.status !== "PAID") return "waiting";
  const plan = planPayout(payout, posting.baseCurrency);
  if (!plan.ok) {
    // Refused because of what the payout is: skipped, not failed. Nothing on Tohyee's side fixes it; it's recorded by hand
    // (or read again after an update, SPC39).
    if (await log(tx, context, { action: "skipped", recordKind: "payout", externalId: id, message: plan.reason })) {
      context.counts.skipped += 1;
    }
    return "refused";
  }
  // Chargebacks and reserves need their accounts chosen first (SPC30). That's
  // fixed on Tohyee's side, so the payout is tried again at each sync ("failed").
  const needsChargebacks = [...plan.charges, ...plan.receipts].some((line) => line.account === "chargebacks");
  const missing = needsChargebacks && !posting.chargebacksAccountCode ? "chargebacks" : (plan.reserveHeld || plan.reserveReleased) && !posting.reserveAccountCode ? "reserve" : null;
  if (missing) {
    const what = missing === "chargebacks" ? "a chargeback" : "a reserve";
    await refused(tx, context, "payout", id, `Payout ${id} has ${what}. Choose a ${missing} account in the ${platformLabel(posting)} settings.`);
    return "failed";
  }
  const accountFor = (line: PayoutLine) => (line.account === "chargebacks" ? posting.chargebacksAccountCode! : posting.feesAccountCode);
  const reference = `${platformLabel(posting)} payout ${id}`;
  // SPF3: the deposit may already be in the books by hand (a transfer out of clearing, SPR9). Then it isn't posted again.
  const inBooks: DepositInBooks =
    plan.direction === "deposit"
      ? await depositAlreadyInBooks(tx, { bankAccountCode: posting.payoutAccountCode, clearingAccountId: posting.clearingAccountId, amount: plan.net, date: plan.date })
      : { kind: "none" };
  if (inBooks.kind === "unsure") {
    if (
      await log(tx, context, {
        action: "skipped",
        recordKind: "payout",
        externalId: id,
        message: `Payout ${id} (${plan.net}) needs a person, so it wasn't posted: ${inBooks.reason} Posting it too could count the money twice. If the deposit is already right in the books, record the payout's fees by hand. Otherwise unreconcile and void the entry made by hand, then choose Try again on payouts.`,
      })
    ) {
      context.counts.skipped += 1;
    }
    return "refused";
  }
  const linkedTransferId = inBooks.kind === "hand_transfer" ? inBooks.transferId : null;
  const made = await attempt(tx, async () => {
    const moveReserve = async (step: string, amount: string | null, from: string, to: string, what: string) =>
      amount === null
        ? null
        : (
            await createTransfer(tx, {
              source: SOURCE,
              idempotencyKey: keyFor(posting, "payout", id, step),
              fromAccountCode: from,
              toAccountCode: to,
              date: plan.date,
              amount,
              reference: `${platformLabel(posting)} reserve ${what}, payout ${id}`,
            })
          ).transfer.id;
    // Money coming back into the clearing account first (won disputes, a released reserve), so it's there to pay out.
    let receiptId: string | null = null;
    if (plan.receipts.length > 0) {
      const { bankTransaction } = await createBankTransaction(tx, {
        source: SOURCE,
        idempotencyKey: keyFor(posting, "payout", id, "receipts"),
        kind: "receive",
        accountId: posting.clearingAccountId,
        contactId: await platformContact(tx, posting),
        date: plan.date,
        reference,
        amountsMode: "no_tax",
        lines: plan.receipts.map((line) => ({ description: line.description, accountCode: accountFor(line), taxCode: null, amount: line.amount })),
      });
      receiptId = bankTransaction.id;
    }
    const releasedId = await moveReserve("reserve-released", plan.reserveReleased, posting.reserveAccountCode!, posting.clearingAccountCode, "released");
    // SPC40: a withdrawal brings the money in from the bank first, so the fees and refunds it covers come out of it.
    const moveNet = async () =>
      (
        await createTransfer(tx, {
          source: SOURCE,
          idempotencyKey: keyFor(posting, "payout", id, "transfer"),
          fromAccountCode: plan.direction === "withdrawal" ? posting.payoutAccountCode : posting.clearingAccountCode,
          toAccountCode: plan.direction === "withdrawal" ? posting.clearingAccountCode : posting.payoutAccountCode,
          date: plan.date,
          amount: plan.net,
          reference: plan.direction === "withdrawal" ? `${platformLabel(posting)} withdrawal, payout ${id}` : reference,
        })
      ).transfer;
    const withdrawn = plan.direction === "withdrawal" ? await moveNet() : null;
    const heldId = await moveReserve("reserve-held", plan.reserveHeld, posting.clearingAccountCode, posting.reserveAccountCode!, "held");
    let bankTransactionId: string | null = null;
    if (plan.charges.length > 0) {
      const { bankTransaction } = await createBankTransaction(tx, {
        source: SOURCE,
        idempotencyKey: keyFor(posting, "payout", id, "fees"),
        kind: "spend",
        accountId: posting.clearingAccountId,
        contactId: await platformContact(tx, posting),
        date: plan.date,
        reference,
        amountsMode: "no_tax",
        lines: plan.charges.map((line) => ({ description: line.description, accountCode: accountFor(line), taxCode: null, amount: line.amount })),
      });
      bankTransactionId = bankTransaction.id;
    }
    const transfer = withdrawn ?? (linkedTransferId ? { id: linkedTransferId } : await moveNet());
    return { transferId: transfer.id, bankTransactionId, receiptId, heldId, releasedId };
  });
  if (!made.ok) {
    await log(tx, context, {
      action: "failed",
      recordKind: "payout",
      externalId: id,
      message: `Payout ${id} (${plan.net}) couldn't be posted: ${errorText(made.error)} It's tried again at the next sync.`,
    });
    context.counts.failed += 1;
    return "failed";
  }
  const value = made.value;
  await saveDocument(tx, posting, "payout", id, {
    state: "done",
    name: `Payout ${id}`,
    transfer_id: value.transferId,
    ...(value.bankTransactionId ? { bank_transaction_id: value.bankTransactionId } : {}),
    ...(value.receiptId ? { receipt_bank_transaction_id: value.receiptId } : {}),
    ...(value.heldId ? { reserve_held_transfer_id: value.heldId } : {}),
    ...(value.releasedId ? { reserve_released_transfer_id: value.releasedId } : {}),
  });
  context.counts.posted = (context.counts.posted ?? 0) + 1;
  const parts = [
    plan.direction === "withdrawal"
      ? `${plan.net} taken from ${posting.payoutAccountCode} into ${posting.clearingAccountCode} (a withdrawal)`
      : inBooks.kind === "hand_transfer"
        ? `${plan.net} from ${posting.clearingAccountCode} to ${posting.payoutAccountCode} was already in the books (a transfer made by hand on ${formatDate(inBooks.date)}), so the payout is linked to it and not posted again`
        : `${plan.net} from ${posting.clearingAccountCode} to ${posting.payoutAccountCode}`,
  ];
  if (plan.charges.length > 0) parts.push(`${plan.charges.map((line) => `${line.amount} to ${accountFor(line)}`).join(", ")} paid out of ${posting.clearingAccountCode}`);
  if (plan.receipts.length > 0) parts.push(`${plan.receipts.map((line) => `${line.amount} from ${accountFor(line)}`).join(", ")} back into ${posting.clearingAccountCode}`);
  if (plan.reserveHeld) parts.push(`${plan.reserveHeld} held in ${posting.reserveAccountCode}`);
  if (plan.reserveReleased) parts.push(`${plan.reserveReleased} released from ${posting.reserveAccountCode}`);
  await log(tx, context, {
    action: "posted",
    recordKind: "payout",
    externalId: id,
    documentType: "transfer",
    documentId: value.transferId,
    message: `Posted payout ${id} on ${plan.date}: ${parts.join("; ")}.`,
  });
  return "posted";
}

/** Payouts already posted for this store (so their transactions aren't fetched again). */
export async function postedPayoutIds(tx: OrgTx, platform: SalesPlatform, storeDomain: string): Promise<Set<string>> {
  const result = await tx.query<{ external_id: string }>(
    "select external_id from sales_platform_documents where platform = $1 and store_domain = $2 and record_kind = 'payout'",
    [platform, storeDomain],
  );
  return new Set(result.rows.map((row) => row.external_id));
}

/**
 * Orders a sync should fetch again because something stopped them on
 * Tohyee's side: the oldest orders first (by the day they were placed), so
 * they post in date order (SPF2), up to 50 a sync.
 */
export async function ordersToRetry(tx: OrgTx, connectionId: string, limit = 50): Promise<string[]> {
  const result = await tx.query<{ external_id: string }>(
    `select d.external_id from sales_platform_documents d left join sales_orders so on so.id = d.sales_order_id
      where d.connection_id = $1 and d.record_kind = 'order' and d.retry
      order by so.order_date nulls last, d.created_at, d.id limit $2`,
    [connectionId, limit],
  );
  return result.rows.map((row) => row.external_id);
}
