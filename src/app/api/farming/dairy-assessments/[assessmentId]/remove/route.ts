import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { removeDairyAssessment } from "@/lib/farming/dairy-assessments";

type Context = { params: Promise<{ assessmentId: string }> };

/** Removes a dairy assessment, keeping it marked removed with the `reason` (DA8). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { assessmentId } = await context.params;
  const body = await readJson(request);
  const assessment = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => removeDairyAssessment(tx, assessmentId, { reason: body.reason }));
  return json(assessment);
});
