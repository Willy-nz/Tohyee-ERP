import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { addDairyFinding } from "@/lib/farming/dairy-assessments";

type Context = { params: Promise<{ assessmentId: string }> };

/** POST: adds one finding (`part`, `section`, `item`, `rating`, `comment`, `actionBy`) to an assessment (DA2). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { assessmentId } = await context.params;
  const body = await readJson(request);
  const finding = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => addDairyFinding(tx, assessmentId, body));
  return json(finding, { status: 201 });
});
