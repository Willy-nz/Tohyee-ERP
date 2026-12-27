import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { answerGstGaps } from "@/lib/reports/gst-gaps";

/**
 * Says how GST periods with no return in Tohyee were handled (admins only,
 * like filing): `answer` is "filed_elsewhere", "missed" or "cleared", for
 * each of `periods` ({ periodStart, periodEnd }). See LG8-LG12.
 */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const result = await withOrganisation(request, body.organisationId, "admin", (tx) =>
    answerGstGaps(tx, { source: body.source, idempotencyKey: body.idempotencyKey, answer: body.answer, periods: body.periods }),
  );
  return json(result, { status: result.created ? 201 : 200 });
});
