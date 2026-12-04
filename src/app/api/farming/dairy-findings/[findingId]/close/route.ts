import { json, readJson, route, withFarmWork } from "@/lib/api/http";
import { closeDairyFinding } from "@/lib/farming/dairy-assessments";

type Context = { params: Promise<{ findingId: string }> };

/** POST: closes a finding as fixed on a day, or as not being done with a note saying why (DA4). Farm staff and up. */
export const POST = route<Context>(async (request, context) => {
  const { findingId } = await context.params;
  const body = await readJson(request);
  const finding = await withFarmWork(request, body.organisationId, "record", (tx) => closeDairyFinding(tx, findingId, { how: body.how, on: body.on, note: body.note }));
  return json(finding);
});
