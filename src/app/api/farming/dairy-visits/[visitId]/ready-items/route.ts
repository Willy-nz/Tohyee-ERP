import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { addReadyItems } from "@/lib/farming/dairy-visits";

type Context = { params: Promise<{ visitId: string }> };

/** POST: adds things to have ready (`items`: names, or `{ item, note }`) to a booked visit (DV4). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { visitId } = await context.params;
  const body = await readJson(request);
  const result = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => addReadyItems(tx, visitId, body.items));
  return json(result, { status: 201 });
});
