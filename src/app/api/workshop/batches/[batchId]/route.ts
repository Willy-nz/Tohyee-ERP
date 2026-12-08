import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getBatch, updateBatch } from "@/lib/workshop/batches";

type Context = { params: Promise<{ batchId: string }> };

/** GET: one batch with its pieces, what's back, each piece's weight, and what it costs (WK14, WKE2). */
export const GET = route<Context>(async (request, context) => {
  const { batchId } = await context.params;
  const batch = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getBatch(tx, batchId));
  return json(batch);
});

/** PATCH: what's on the batch's note and when it's due back (`etaOn`, `finish`, `greeting`, `mixups`, `note`, `contactId`, and `settledNote`: why nothing more is owed on it, WKE5); only what's given changes (WKN1). Bookkeepers and up. */
export const PATCH = route<Context>(async (request, context) => {
  const { batchId } = await context.params;
  const body = await readJson(request);
  const batch = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    updateBatch(tx, batchId, { etaOn: body.etaOn, finish: body.finish, greeting: body.greeting, mixups: body.mixups, note: body.note, contactId: body.contactId, settledNote: body.settledNote }),
  );
  return json(batch);
});
