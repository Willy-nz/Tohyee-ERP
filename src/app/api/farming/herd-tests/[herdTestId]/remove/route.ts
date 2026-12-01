import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { removeHerdTest } from "@/lib/farming/herd-tests";

type Context = { params: Promise<{ herdTestId: string }> };

/** Removes a herd test and its results, keeping them marked removed with the `reason` (HT6). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { herdTestId } = await context.params;
  const body = await readJson(request);
  const test = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => removeHerdTest(tx, herdTestId, { reason: body.reason }));
  return json(test);
});
