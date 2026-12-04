import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { reopenDairyFinding } from "@/lib/farming/dairy-assessments";

type Context = { params: Promise<{ findingId: string }> };

/** POST: opens a closed finding again (DA4). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { findingId } = await context.params;
  const body = await readJson(request);
  const finding = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => reopenDairyFinding(tx, findingId));
  return json(finding);
});
