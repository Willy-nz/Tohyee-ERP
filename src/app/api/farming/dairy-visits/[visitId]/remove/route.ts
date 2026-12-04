import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { removeDairyVisit } from "@/lib/farming/dairy-visits";

type Context = { params: Promise<{ visitId: string }> };

/** Removes a booked visit, keeping it marked removed with the `reason` (DV7). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { visitId } = await context.params;
  const body = await readJson(request);
  const visit = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => removeDairyVisit(tx, visitId, { reason: body.reason }));
  return json(visit);
});
