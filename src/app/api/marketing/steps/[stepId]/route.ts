import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { changeStep, removeStep } from "@/lib/marketing/goals";

type Context = { params: Promise<{ stepId: string }> };

/** PATCH: changes what's sent: `words`, `goalId`, `nextUp`, `done`, or its place with `move` (up or down). */
export const PATCH = route<Context>(async (request, context) => {
  const { stepId } = await context.params;
  const body = await readJson(request);
  return json({ step: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => changeStep(tx, stepId, body)) });
});

/** DELETE: removes it for good. */
export const DELETE = route<Context>(async (request, context) => {
  const { stepId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => removeStep(tx, stepId));
  return json({ removed: true });
});
