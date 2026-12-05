import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { receiveBatch } from "@/lib/workshop/batches";

type Context = { params: Promise<{ batchId: string }> };

/** POST: records pieces coming back (`items`: jobId, outcome back or redo, note, weightGrams), on `receivedOn` (WK16). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { batchId } = await context.params;
  const body = await readJson(request);
  const batch = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => receiveBatch(tx, batchId, { receivedOn: body.receivedOn, items: body.items }));
  return json(batch);
});
