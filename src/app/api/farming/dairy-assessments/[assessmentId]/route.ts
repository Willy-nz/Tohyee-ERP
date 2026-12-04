import { json, route, searchParams, withFarmWork } from "@/lib/api/http";
import { getDairyAssessment } from "@/lib/farming/dairy-assessments";

type Context = { params: Promise<{ assessmentId: string }> };

/** GET: one dairy assessment with every finding (DA5). */
export const GET = route<Context>(async (request, context) => {
  const { assessmentId } = await context.params;
  const assessment = await withFarmWork(request, searchParams(request).get("organisationId"), "read", (tx) => getDairyAssessment(tx, assessmentId));
  return json(assessment);
});
