import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { moveGoal, removeGoal, saveGoal } from "@/lib/marketing/goals";

type Context = { params: Promise<{ goalId: string }> };

/** PATCH: changes what's sent; `version` is the one it was changed from. `move` (up or down) changes its place instead. */
export const PATCH = route<Context>(async (request, context) => {
  const { goalId } = await context.params;
  const body = await readJson(request);
  await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    if (body.move === undefined) await saveGoal(tx, goalId, body);
    else await moveGoal(tx, goalId, body.move);
  });
  return json({ goalId });
});

/** DELETE: removes it and its steps for good. */
export const DELETE = route<Context>(async (request, context) => {
  const { goalId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => removeGoal(tx, goalId));
  return json({ removed: true });
});
