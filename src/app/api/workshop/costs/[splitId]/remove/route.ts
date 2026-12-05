import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { removeCostSplit } from "@/lib/workshop/costs";

type Context = { params: Promise<{ splitId: string }> };

/** POST: takes a bill line's cost off its jobs, with a reason; shares already in cost of sales go back to work in progress (WKC9). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { splitId } = await context.params;
  const body = await readJson(request);
  const split = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => removeCostSplit(tx, splitId, { reason: body.reason }));
  return json({ split });
});
