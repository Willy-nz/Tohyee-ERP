import { json, route, searchParams, withFarmWork } from "@/lib/api/http";
import { openDairyFindings } from "@/lib/farming/dairy-assessments";

type Context = { params: Promise<{ farmId: string }> };

/** GET: everything still to put right from the farm's dairy assessments, most pressing first (DA6). */
export const GET = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const findings = await withFarmWork(request, searchParams(request).get("organisationId"), "read", (tx) => openDairyFindings(tx, { farmId }));
  return json({ findings });
});
