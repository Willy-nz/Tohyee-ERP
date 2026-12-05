import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getBatch } from "@/lib/workshop/batches";

type Context = { params: Promise<{ batchId: string }> };

/** GET: one batch with its pieces, what's back and each piece's weight (WK14). */
export const GET = route<Context>(async (request, context) => {
  const { batchId } = await context.params;
  const batch = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getBatch(tx, batchId));
  return json(batch);
});
