import { ConflictError } from "@/lib/errors";
import {
  type GcCreditor,
  type GcPayment,
  getBillingRequest,
  getMandate,
  getPayment,
  type GoCardlessCredentials,
  GoCardlessError,
  listCreditors,
  listMandatePayments,
} from "@/lib/payments/gocardless-client";

/*
 * Checks around GoCardless that keep money where it belongs: that a new
 * access token is for the same creditor (GC12), and that a payment
 * GoCardless already has really is this organisation's collection of this
 * invoice (GC13). Network calls only; nothing here opens a transaction.
 */

/** GC13: invoice numbers in the database start again in every organisation, so the key carries the organisation. */
export const collectionKey = (organisationId: string, invoiceId: string, attempt: string): string => `tohyee-${organisationId}-invoice-${invoiceId}-${attempt}`;
export const authorityKey = (organisationId: string, contactId: string, attempt: string): string => `tohyee-${organisationId}-authority-${contactId}-${attempt}`;

export type ExpectedPayment = { organisationId: string; invoiceId: string; mandateId: string };

/** Why a payment isn't the one expected, in a few words, or null when it is. Payments asked for before GC13 don't name the organisation. */
export function paymentMismatch(payment: GcPayment, expected: ExpectedPayment): string | null {
  const metadata = payment.metadata ?? {};
  if (metadata.tohyee_organisation && metadata.tohyee_organisation !== expected.organisationId) return "it was asked for by another Tohyee organisation";
  if (expected.mandateId && payment.links?.mandate && payment.links.mandate !== expected.mandateId) return "it's on another authority";
  if (metadata.tohyee_invoice && metadata.tohyee_invoice !== expected.invoiceId) return "it's for another invoice";
  return null;
}

/**
 * A payment GoCardless already has for this invoice, on this customer's
 * authority, that isn't in the books: one whose answer was lost, or asked for
 * under the keys used before GC13. Looked for before every new collection, so
 * no invoice is asked for twice. Null when there's none.
 */
export async function unrecordedPayment(
  credentials: GoCardlessCredentials,
  expected: ExpectedPayment,
  recorded: ReadonlySet<string>,
): Promise<GcPayment | null> {
  const found = (await listMandatePayments(credentials, expected.mandateId)).filter(
    (payment) => payment.metadata?.tohyee_invoice === expected.invoiceId && !recorded.has(payment.id),
  );
  if (found.some((payment) => payment.metadata?.tohyee_organisation && payment.metadata.tohyee_organisation !== expected.organisationId)) {
    throw new ConflictError(
      `GoCardless already has a payment for this invoice, asked for by another Tohyee organisation with the same customer authority, so Tohyee didn't ask again. Check it in GoCardless.`,
    );
  }
  // One still going, or collected, comes before one that was cancelled or failed.
  const ended = (payment: GcPayment) => ["cancelled", "failed", "customer_approval_denied", "charged_back"].includes(payment.status);
  return found.find((payment) => !ended(payment)) ?? found[0] ?? null;
}

/** Something this organisation already has in GoCardless, to prove a token reads the same account. */
export type KnownRecord = { kind: "payment" | "mandate" | "billing_request"; id: string };

const DIFFERENT = "That token is for a different GoCardless account. Use a token from the account that's connected, or disconnect first.";

/**
 * GC12: the creditor a replacement token belongs to, or an error when it
 * isn't the connected one. A connection made before the creditor was kept is
 * proved by its old token, or (that one revoked) by the new token reading a
 * payment or authority the organisation already has.
 */
export async function sameCreditor(input: {
  next: GoCardlessCredentials;
  current: GoCardlessCredentials | null;
  creditorId: string | null;
  known: KnownRecord | null;
}): Promise<GcCreditor> {
  const { next, current, known } = input;
  const creditors = await listCreditors(next);
  const pick = (id: string) => {
    const match = creditors.find((creditor) => creditor.id === id);
    if (!match) throw new ConflictError(DIFFERENT);
    return match;
  };
  if (input.creditorId) return pick(input.creditorId);
  if (current) {
    let old: GcCreditor | null = null;
    try {
      old = (await listCreditors(current))[0];
    } catch (error) {
      // Refused: revoked, as expected. Anything else (GoCardless down) is no answer either; what's known below decides.
      if (!(error instanceof GoCardlessError)) throw error;
    }
    if (old) return pick(old.id);
  }
  // Nothing asked of GoCardless yet: nothing can be mixed up.
  if (!known) return creditors[0];
  try {
    const record = known.kind === "payment" ? await getPayment(next, known.id) : known.kind === "mandate" ? await getMandate(next, known.id) : await getBillingRequest(next, known.id);
    if (record?.id !== known.id) throw new ConflictError(DIFFERENT);
    const owner = record.links && "creditor" in record.links ? record.links.creditor : null;
    return owner ? pick(owner) : creditors[0];
  } catch (error) {
    if (error instanceof GoCardlessError && error.status >= 400 && error.status < 500 && error.status !== 429) throw new ConflictError(DIFFERENT);
    throw error;
  }
}
