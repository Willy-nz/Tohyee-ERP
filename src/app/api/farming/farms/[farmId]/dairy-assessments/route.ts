import { json, readJson, route, searchParams, withFarmWork, withOrganisation } from "@/lib/api/http";
import { listDairyAssessments, recordDairyAssessment } from "@/lib/farming/dairy-assessments";
import { requireIdempotencyKey } from "@/lib/validation";

type Context = { params: Promise<{ farmId: string }> };

/** GET: the farm's dairy assessments, newest first, with how many findings are open; `includeRemoved=true` adds removed ones (DA5). */
export const GET = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const query = searchParams(request);
  const assessments = await withFarmWork(request, query.get("organisationId"), "read", (tx) => listDairyAssessments(tx, { farmId, includeRemoved: query.get("includeRemoved") }));
  return json({ assessments });
});

/** POST: saves an assessment as its report gives it, bookkeepers and up (DA1, DA2). */
export const POST = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const body = await readJson(request);
  const key = body.idempotencyKey === undefined || body.idempotencyKey === null || body.idempotencyKey === "" ? null : requireIdempotencyKey(body.idempotencyKey);
  const saved = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    recordDairyAssessment(tx, {
      farmId,
      supplyNumber: body.supplyNumber,
      assessedOn: body.assessedOn,
      visitType: body.visitType,
      assessor: body.assessor,
      overallResult: body.overallResult,
      sectionGrades: body.sectionGrades,
      verificationOutcome: body.verificationOutcome,
      reverifyBy: body.reverifyBy,
      auditOutcome: body.auditOutcome,
      note: body.note,
      findings: body.findings,
      source: "typed",
      operationKey: key ? `screen:${key}` : null,
    }),
  );
  return json(saved, { status: saved.created ? 201 : 200 });
});
