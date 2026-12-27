import type { OrgTx } from "@/lib/db/org-transaction";
import { isRegisteredOn } from "@/lib/tax/registration";
import { getCreditNote } from "@/lib/credit-notes/service";
import { getInvoice, type InvoiceLine } from "@/lib/invoices/service";
import type { AmountsMode } from "@/lib/invoices/amounts";
import { currencyMinorUnits } from "@/lib/money/currency";
import { add, dec, toFixedString } from "@/lib/money/decimal";
import { getOrganisationSettings } from "@/lib/organisations/settings";
import { getPurchaseOrder } from "@/lib/purchase-orders/service";
import { currentPayPalUrl } from "@/lib/payments/paypal";
import { currentPaymentLinkUrl } from "@/lib/payments/stripe";
import { getQuote } from "@/lib/quotes/service";
import { type PrintKind, PRINT_KINDS, type TaxLabels, taxLabels } from "@/lib/documents/tax-invoice";
import { requireOneOf } from "@/lib/validation";

/**
 * Everything a printed invoice, credit note, quote or purchase order shows
 * (examples PD1-PD8, PO8): the organisation's name, address, GST number and
 * payment details, the customer's (or, on a purchase order, the supplier's)
 * name and billing address, the lines, GST and totals, and the dates. Worked
 * out from the stored document; nothing is stored or posted.
 */
export type PrintedLine = Pick<InvoiceLine, "lineOrder" | "description" | "quantity" | "unitPrice" | "discountPercent" | "taxRate" | "lineAmount" | "taxAmount"> & {
  unitName: string | null;
};

export type PrintedDocument = {
  kind: PrintKind;
  labels: TaxLabels;
  organisation: { name: string; postalAddress: string | null; gstNumber: string | null };
  /** contactIdentifier: the email or phone printed when there's no address. */
  customer: { name: string; billingAddress: string | null; contactIdentifier: string | null };
  number: string | null;
  status: string;
  date: string;
  /** Invoices: the due date. Quotes: the expiry date. Credit notes: none. */
  dueDate: string | null;
  expiryDate: string | null;
  reference: string | null;
  /** Credit notes only: the invoices it corrects, as far as Tohyee knows (PD9). There can be none or several. */
  invoiceNumbers: string[];
  terms: string | null;
  amountsMode: AmountsMode;
  currencyCode: string;
  lines: PrintedLine[];
  subtotal: string;
  taxTotal: string;
  total: string;
  /** Invoices only: what's been paid or credited, and what's still due. */
  amountPaid: string | null;
  amountDue: string | null;
  /** Printed on approved invoices only (not credit notes or quotes). */
  paymentDetails: string | null;
  /** Invoices with Pay now (PN2): the Stripe payment link for the amount due. */
  payNowUrl: string | null;
  /** Invoices with Pay with PayPal (PPN2): PayPal's page for its copy of the invoice. */
  payPalUrl: string | null;
  /** Purchase orders only (PO8): where and when to deliver. */
  deliveryDate: string | null;
  deliveryAddress: string | null;
  deliveryInstructions: string | null;
};

const NO_DELIVERY = { deliveryDate: null, deliveryAddress: null, deliveryInstructions: null };

function printedLines(lines: Array<Pick<InvoiceLine, "lineOrder" | "description" | "quantity" | "unitPrice" | "discountPercent" | "unitName" | "taxRate" | "lineAmount" | "taxAmount">>): PrintedLine[] {
  return lines.map((line) => ({
    lineOrder: line.lineOrder,
    description: line.description,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    discountPercent: line.discountPercent,
    unitName: line.unitName,
    taxRate: line.taxRate,
    lineAmount: line.lineAmount,
    taxAmount: line.taxAmount,
  }));
}

/**
 * PD9: the invoices a credit note corrects: the one its goods were returned
 * from and the ones its credit is applied to now.
 */
export async function creditNoteInvoiceNumbers(tx: OrgTx, creditNoteId: string): Promise<string[]> {
  const found = await tx.query<{ invoice_number: string }>(
    `select i.invoice_number from sales_invoices i
      where i.invoice_number is not null
        and (i.id = (select return_invoice_id from sales_credit_notes where id = $1)
             or i.id in (select a.invoice_id from sales_credit_note_applications a where a.credit_note_id = $1 and a.status = 'active'))
      order by i.invoice_date, i.id`,
    [creditNoteId],
  );
  return found.rows.map((row) => row.invoice_number);
}

/** PD9: shown on screen when nothing says what a credit note corrects. Null when it's linked, or has a reference that may say. */
export function creditNoteLinkWarning(creditNote: { status: string; reference: string | null }, invoiceNumbers: readonly string[]): string | null {
  if (creditNote.status === "voided" || invoiceNumbers.length > 0 || (creditNote.reference ?? "").trim() !== "") return null;
  return "Nothing on this credit note says which invoice or invoices it corrects. Apply it to them, or put their numbers in its reference.";
}

/** The date that decides whether a document is a tax document. */
function documentDate(loaded: { kind: string; document: unknown }): string {
  const document = loaded.document as { invoiceDate?: string; creditNoteDate?: string; quoteDate?: string; orderDate?: string; date?: string };
  return document.invoiceDate ?? document.creditNoteDate ?? document.quoteDate ?? document.orderDate ?? document.date ?? "9999-12-31";
}

export async function printedDocument(tx: OrgTx, kindInput: unknown, id: unknown): Promise<PrintedDocument> {
  const kind = requireOneOf(kindInput, "kind", PRINT_KINDS);
  const settings = await getOrganisationSettings(tx);
  const loaded =
    kind === "invoice"
      ? { kind, document: await getInvoice(tx, id) }
      : kind === "credit_note"
        ? { kind, document: await getCreditNote(tx, id) }
        : kind === "quote"
          ? { kind, document: await getQuote(tx, id) }
          : { kind, document: await getPurchaseOrder(tx, id) };
  const { document } = loaded;
  const contact = await tx.query<{ name: string; postal_address: string | null; email: string | null; phone: string | null }>(
    "select name, postal_address, email, phone from contacts where id = $1",
    [document.contactId],
  );
  const found = contact.rows[0];
  const present = (value: string | null) => (value && value.trim() !== "" ? value.trim() : null);
  // The billing address, else email, else phone: each one of IRD's identifiers.
  const identifier = present(found.postal_address) ?? present(found.email) ?? present(found.phone);
  const customer = {
    name: found.name,
    billingAddress: found.postal_address,
    // Printed under the name when there's no address but one is needed (over $1,000).
    contactIdentifier: present(found.postal_address) ? null : (present(found.email) ?? present(found.phone)),
  };
  const labels = taxLabels({
    kind,
    status: document.status,
    amountsMode: document.amountsMode,
    total: document.total,
    taxTotal: document.taxTotal,
    organisationGstNumber: settings.gstNumber,
    // NR5-NR6: a tax document only when registered for GST on its date.
    gstRegisteredOnDate: isRegisteredOn(
      { registered: settings.gstRegistered, from: settings.gstRegisteredFrom, until: settings.gstRegisteredUntil },
      documentDate(loaded),
    ),
    buyerIdentifier: identifier,
  });
  const invoiceNumbers = loaded.kind === "credit_note" ? await creditNoteInvoiceNumbers(tx, document.id) : [];
  const linkWarning = loaded.kind === "credit_note" ? creditNoteLinkWarning(loaded.document, invoiceNumbers) : null;
  if (linkWarning) labels.warnings.push(linkWarning);
  const base = {
    kind,
    labels,
    organisation: { name: settings.displayName, postalAddress: settings.postalAddress, gstNumber: labels.isTaxDocument ? settings.gstNumber : null },
    customer,
    status: document.status,
    reference: document.reference,
    invoiceNumbers,
    amountsMode: document.amountsMode,
    currencyCode: document.currencyCode,
    lines: printedLines(document.lines),
    subtotal: document.subtotal,
    taxTotal: document.taxTotal,
    total: document.total,
  };
  if (loaded.kind === "invoice") {
    const invoice = loaded.document;
    const approved = invoice.status === "approved";
    return {
      ...base,
      number: invoice.invoiceNumber,
      date: invoice.invoiceDate,
      dueDate: invoice.dueDate,
      expiryDate: null,
      terms: null,
      amountPaid: approved ? paidAndCredited(invoice.amountPaid, invoice.amountCredited, invoice.currencyCode) : null,
      amountDue: approved ? invoice.amountDue : null,
      paymentDetails: approved ? settings.paymentDetails : null,
      payNowUrl: approved ? await currentPaymentLinkUrl(tx, invoice.id) : null,
      payPalUrl: approved ? await currentPayPalUrl(tx, invoice.id) : null,
      ...NO_DELIVERY,
    };
  }
  if (loaded.kind === "credit_note") {
    return {
      ...base,
      number: loaded.document.creditNoteNumber,
      date: loaded.document.creditNoteDate,
      dueDate: null,
      expiryDate: null,
      terms: null,
      amountPaid: null,
      amountDue: null,
      paymentDetails: null,
      payNowUrl: null,
      payPalUrl: null,
      ...NO_DELIVERY,
    };
  }
  if (loaded.kind === "purchase_order") {
    const order = loaded.document;
    return {
      ...base,
      number: order.poNumber,
      date: order.orderDate,
      dueDate: null,
      expiryDate: null,
      terms: null,
      amountPaid: null,
      amountDue: null,
      paymentDetails: null,
      payNowUrl: null,
      payPalUrl: null,
      deliveryDate: order.deliveryDate,
      deliveryAddress: order.deliveryAddress,
      deliveryInstructions: order.deliveryInstructions,
    };
  }
  const quote = loaded.document;
  return {
    ...base,
    number: quote.quoteNumber,
    date: quote.quoteDate,
    dueDate: null,
    expiryDate: quote.expiryDate,
    terms: quote.terms,
    amountPaid: null,
    amountDue: null,
    paymentDetails: null,
    payNowUrl: null,
    payPalUrl: null,
    ...NO_DELIVERY,
  };
}

function paidAndCredited(paid: string, credited: string, currencyCode: string): string {
  return toFixedString(add(dec(paid), dec(credited)), currencyMinorUnits(currencyCode));
}
