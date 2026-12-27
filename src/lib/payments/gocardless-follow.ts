import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { recordPayment, voidPayment } from "@/lib/invoices/payments";
import { postJournal } from "@/lib/ledger/journals";
import { add, cmp, type Decimal, dec, divide, neg, toFixedString } from "@/lib/money/decimal";
import type { GcPayment } from "@/lib/payments/gocardless-client";
import { paymentMismatch } from "@/lib/payments/gocardless-guards";

/*
 * What each GoCardless answer does to the books (GC4-GC7, GC11, GC13): a
 * collection followed to its end, and a payout posted. One short
 * transaction each; the network calls are in gocardless.ts.
 */

export const SCHEDULED = new Set(["pending_customer_approval", "pending_submission", "submitted"]);
const CONFIRMED = new Set(["confirmed", "paid_out"]);
const FAILED = new Set(["failed", "charged_back", "customer_approval_denied"]);

export type GoCardlessCheck = { collected: number; recorded: number; failed: number; payouts: number; error: string | null };

export type FollowedCollection = {
  id: string;
  invoice_id: string;
  provider_payment_id: string;
  amount: string;
  status: string;
  provider_status: string | null;
  customer_payment_id: string | null;
  retries: number;
  cancelling_because: string | null;
  notice: string | null;
  mandate_id: string | null;
};

/** Whole cents as GoCardless takes them, and back. */
export const centsOf = (amount: Decimal): number => Number(toFixedString(amount, 2).replace(".", ""));
export function dollarsOf(cents: number): Decimal {
  if (!Number.isSafeInteger(cents)) throw new ValidationError(`GoCardless sent an amount that isn't whole cents (${cents}).`);
  return divide(dec(String(cents)), dec("100"), 2);
}

/**
 * GC13: a payment kept for an invoice that turns out to be someone else's
 * (two organisations sharing a GoCardless account, before the keys carried
 * the organisation). It's never recorded as this invoice's money; one that
 * already was is left for a person, who can see both sides.
 */
async function notOurPayment(tx: OrgTx, collection: FollowedCollection, why: string): Promise<void> {
  const kept = collection.customer_payment_id !== null;
  const notice = kept
    ? `GoCardless payment ${collection.provider_payment_id} isn't this invoice's (${why}). Its payment here may be wrong: check it in GoCardless, and void it if this customer wasn't charged.`
    : `GoCardless payment ${collection.provider_payment_id} isn't this invoice's (${why}), so this customer wasn't charged by it.`;
  if (collection.notice === notice) return;
  if (kept) await tx.query("update gocardless_collections set notice = $2, updated_at = now() where id = $1", [collection.id, notice]);
  else await tx.query("update gocardless_collections set status = 'cancelled', stopped_in_gocardless = true, notice = $2, updated_at = now() where id = $1", [collection.id, notice]);
  await writeAuditEvent(tx, { eventType: "gocardless.collection_not_ours", entityType: "sales_invoice", entityId: collection.invoice_id, details: { payment: collection.provider_payment_id, reason: why } });
}

/**
 * GC13: checks a kept payment against what was asked for, before anything is
 * recorded from it. False when it's someone else's. One asked for before the
 * invoice's amount changed (its answer was lost) takes the amount GoCardless
 * is really collecting.
 */
export async function setRight(tx: OrgTx, organisationId: string, collection: FollowedCollection, payment: GcPayment): Promise<boolean> {
  const wrong = paymentMismatch(payment, { organisationId, invoiceId: collection.invoice_id, mandateId: collection.mandate_id ?? "" });
  if (wrong) {
    await notOurPayment(tx, collection, wrong);
    return false;
  }
  const actual = dollarsOf(payment.amount);
  if (cmp(actual, dec(collection.amount)) === 0) {
    // Once recorded, only a difference leaves a notice, and there isn't one now.
    if (collection.customer_payment_id !== null) await keepNotice(tx, collection, null);
    return true;
  }
  if (collection.customer_payment_id === null) {
    collection.amount = toFixedString(actual, 2);
    await tx.query("update gocardless_collections set amount = $2::numeric, updated_at = now() where id = $1", [collection.id, collection.amount]);
    return true;
  }
  await keepNotice(tx, collection, await differenceNotice(tx, collection, toFixedString(actual, 2)));
  return true;
}

async function keepNotice(tx: OrgTx, collection: FollowedCollection, notice: string | null): Promise<void> {
  if (collection.notice === notice) return;
  await tx.query("update gocardless_collections set notice = $2, updated_at = now() where id = $1", [collection.id, notice]);
  collection.notice = notice;
}

/** What's still to put right when GoCardless collected another amount: nothing once the recorded payment is voided and the real amount recorded. */
async function differenceNotice(tx: OrgTx, collection: FollowedCollection, actual: string): Promise<string | null> {
  const recorded = toFixedString(dec(collection.amount), 2);
  const payments = await tx.query<{ voided: boolean; corrected: boolean }>(
    `select p.status = 'voided' as voided,
            exists (select 1 from customer_payments o where o.invoice_id = p.invoice_id and o.id <> p.id and o.status <> 'voided' and o.amount = $2::numeric) as corrected
       from customer_payments p where p.id = $1`,
    [collection.customer_payment_id, actual],
  );
  const payment = payments.rows[0];
  if (!payment?.voided) return `GoCardless collected ${actual}, but ${recorded} was recorded here. Correct the payment by hand.`;
  return payment.corrected ? null : `GoCardless collected ${actual}. The ${recorded} recorded here was voided, so record ${actual} by hand into the clearing account.`;
}

/** Brings one collection up to date with GoCardless's payment. `stopped`: someone cancelled it in GoCardless (GC11). */
export async function followPayment(
  tx: OrgTx,
  collection: FollowedCollection,
  payment: GcPayment,
  clearingCode: string | null,
  today: string,
  result: GoCardlessCheck,
  stopped: boolean,
): Promise<void> {
  if (SCHEDULED.has(payment.status)) {
    await tx.query("update gocardless_collections set provider_status = $2, charge_date = coalesce($3, charge_date), updated_at = now() where id = $1", [
      collection.id,
      payment.status,
      payment.charge_date,
    ]);
    return;
  }
  if (CONFIRMED.has(payment.status)) {
    let paymentId = collection.customer_payment_id;
    // GC13: a difference setRight found stays until it's put right, whatever GoCardless's status does.
    let notice: string | null = paymentId ? collection.notice : null;
    if (!paymentId) {
      if (!clearingCode) {
        notice = "Collected, but no clearing account is chosen in Settings › Online payments, so the payment wasn't recorded.";
      } else {
        try {
          const recorded = await recordPayment(tx, collection.invoice_id, {
            source: "gocardless",
            // Each try of a payment (GC6 "Try again") is recorded with its own key, as the earlier one may have been voided.
            idempotencyKey: `gocardless-${collection.provider_payment_id}-${collection.id}-${collection.retries}`,
            paymentDate: payment.charge_date ?? today,
            amount: toFixedString(dec(collection.amount), 2),
            bankAccountCode: clearingCode,
            reference: `GoCardless ${collection.provider_payment_id}`,
          });
          paymentId = recorded.payment.id;
          result.recorded += 1;
        } catch (error) {
          notice = `Collected ${toFixedString(dec(collection.amount), 2)}, but it couldn't be recorded: ${error instanceof Error ? error.message : String(error)} Record it by hand into the clearing account.`.slice(0, 1000);
        }
      }
    }
    await tx.query(
      "update gocardless_collections set status = 'confirmed', provider_status = $2, customer_payment_id = $3, notice = $4, updated_at = now() where id = $1",
      [collection.id, payment.status, paymentId, notice],
    );
    if (paymentId && !collection.customer_payment_id) {
      await writeAuditEvent(tx, { eventType: "invoice.paid_by_direct_debit", entityType: "sales_invoice", entityId: collection.invoice_id, details: { payment: collection.provider_payment_id, paymentId } });
    }
    return;
  }
  if (FAILED.has(payment.status)) {
    // GC6: the payment recorded for it, if any, is voided; the invoice is due again.
    const byHand = collection.customer_payment_id !== null && (await tx.query("select 1 from customer_payments where id = $1 and status = 'voided'", [collection.customer_payment_id])).rowCount === 1;
    if (collection.customer_payment_id && !byHand) {
      await voidPayment(tx, collection.invoice_id, collection.customer_payment_id, {
        source: "gocardless",
        idempotencyKey: `gocardless-void-${collection.provider_payment_id}-${collection.customer_payment_id}`,
        voidDate: today,
      });
    }
    const reason = payment.status === "charged_back" ? "The customer's bank reversed it (a chargeback)." : payment.status === "customer_approval_denied" ? "The customer didn't approve it." : "GoCardless says it failed.";
    await tx.query(
      "update gocardless_collections set status = 'failed', provider_status = $2, failure_reason = $3, customer_payment_id = null, notice = $4, updated_at = now() where id = $1",
      [collection.id, payment.status, reason, byHand ? "Its payment here was voided by hand. If another was recorded in its place, void that too." : null],
    );
    await writeAuditEvent(tx, { eventType: "gocardless.collection_failed", entityType: "sales_invoice", entityId: collection.invoice_id, details: { payment: collection.provider_payment_id, status: payment.status } });
    result.failed += 1;
    return;
  }
  // Cancelled by GoCardless (an authority cancelled, GC7) or in its dashboard.
  await tx.query(
    `update gocardless_collections set status = 'cancelled', provider_status = $2, notice = $3, stopped_in_gocardless = $4, cancelling_because = null, updated_at = now()
      where id = $1`,
    [
      collection.id,
      payment.status,
      collection.cancelling_because ? `Cancelled because ${collection.cancelling_because}.` : stopped ? "Cancelled in GoCardless." : (collection.notice ?? `GoCardless says the collection is ${payment.status}.`),
      stopped,
    ],
  );
  await writeAuditEvent(tx, { eventType: "gocardless.collection_cancelled", entityType: "sales_invoice", entityId: collection.invoice_id, details: { payment: collection.provider_payment_id, inGoCardless: stopped } });
}

/** GC5: Dr payout bank account, fees to their account, Cr the clearing account. Once per payout. */
export async function postPayout(tx: OrgTx, payout: { id: string; amount: number; deducted_fees: number; arrival_date: string | null; reference: string | null }, row: { payout_code: string | null; fees_code: string | null; clearing_code: string | null }): Promise<boolean> {
  const seen = await tx.query("select 1 from gocardless_payouts where payout_id = $1", [payout.id]);
  if ((seen.rowCount ?? 0) > 0) return false;
  // Cents from GoCardless are whole numbers; turned into dollars with the decimal library, never floats.
  const amountDec = dollarsOf(payout.amount);
  const feesDec = dollarsOf(payout.deducted_fees);
  const grossDec = add(amountDec, feesDec);
  const fixed = (value: Decimal) => toFixedString(value, 2);
  const amount = amountDec;
  const fees = feesDec;
  const gross = grossDec;
  const lines = [
    { accountCode: row.payout_code, debitAmount: fixed(amount), creditAmount: "0", description: `GoCardless payout ${payout.reference ?? payout.id}` },
    ...(payout.deducted_fees !== 0
      ? [
          {
            accountCode: row.fees_code,
            debitAmount: payout.deducted_fees > 0 ? fixed(fees) : "0",
            creditAmount: payout.deducted_fees < 0 ? fixed(neg(fees)) : "0",
            description: "GoCardless fees",
          },
        ]
      : []),
    { accountCode: row.clearing_code, debitAmount: "0", creditAmount: fixed(gross), description: `GoCardless payout ${payout.reference ?? payout.id}` },
  ];
  const posted = await postJournal(tx, {
    source: "gocardless",
    idempotencyKey: `gocardless-payout-${payout.id}`,
    postingDate: payout.arrival_date,
    reference: `GoCardless ${payout.reference ?? payout.id}`.slice(0, 100),
    description: "GoCardless payout: collected direct debits less fees",
    lines,
  });
  await tx.query(
    "insert into gocardless_payouts (payout_id, amount, fees, arrival_date, reference, journal_id) values ($1, $2::numeric, $3::numeric, $4, $5, $6)",
    [payout.id, fixed(amount), fixed(fees), payout.arrival_date, payout.reference, posted.journal.id],
  );
  return true;
}
