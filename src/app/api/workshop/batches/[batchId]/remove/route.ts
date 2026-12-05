import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { removeBatch } from "@/lib/workshop/batches";

type Context = { params: Promise<{ batchId: string }> };

/** POST: removes a batch saved wrongly, keeping it marked removed with the `reason` (WK14). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { batchId } = await context.params;
  const body = await readJson(request);
  const batch = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => removeBatch(tx, batchId, { reason: body.reason }));
  return json(batch);
});
