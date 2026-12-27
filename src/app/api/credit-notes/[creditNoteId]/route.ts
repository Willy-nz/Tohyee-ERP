import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { creditNoteInvoiceNumbers, creditNoteLinkWarning } from "@/lib/printed-documents/print";
import { deleteCreditNote, getCreditNote, updateCreditNote } from "@/lib/credit-notes/service";

type Context = { params: Promise<{ creditNoteId: string }> };

export const GET = route<Context>(async (request, context) => {
  const { creditNoteId } = await context.params;
  const result = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", async (tx) => {
    const creditNote = await getCreditNote(tx, creditNoteId);
    // PD9: a warning when nothing says which invoices it corrects.
    return { creditNote, linkWarning: creditNoteLinkWarning(creditNote, await creditNoteInvoiceNumbers(tx, creditNote.id)) };
  });
  return json(result);
});

/** Edits a draft. Fields left out keep their values; `lines` replaces every line. */
export const PATCH = route<Context>(async (request, context) => {
  const { creditNoteId } = await context.params;
  const body = await readJson(request);
  const creditNote = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    updateCreditNote(tx, creditNoteId, {
      contactId: body.contactId,
      creditNoteDate: body.creditNoteDate,
      reference: body.reference,
      amountsMode: body.amountsMode,
      lines: body.lines,
      customFields: body.customFields,
      salespersonId: body.salespersonId,
      exchangeRate: body.exchangeRate,
      returnInvoiceId: body.returnInvoiceId,
    }),
  );
  return json({ creditNote });
});

/** Deletes a draft. Approved credit notes are voided instead. */
export const DELETE = route<Context>(async (request, context) => {
  const { creditNoteId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) =>
    deleteCreditNote(tx, creditNoteId),
  );
  return json({ ok: true });
});
