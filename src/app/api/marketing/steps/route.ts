import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { addSteps } from "@/lib/marketing/goals";

/** POST: adds a step: `words`, and if wanted its `goalId` and `nextUp` (MKT30). */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const [step] = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => addSteps(tx, { goalId: body.goalId, steps: [body.words], nextUp: body.nextUp }));
  return json({ step }, { status: 201 });
});
