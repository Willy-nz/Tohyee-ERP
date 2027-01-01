import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { analyticsOn } from "@/lib/marketing/figures";
import { finishGoals, readFollowers, readGoals, saveGoal } from "@/lib/marketing/goals";
import { requireMarketing } from "@/lib/organisations/marketing-switch";

/** GET: every goal with how far along it is, all steps, and what to do next (MKT29, MKT30). */
export const GET = route(async (request) => {
  const organisationId = searchParams(request).get("organisationId");
  const read = await withOrganisation(request, organisationId, "viewer", (tx) => readGoals(tx));
  // Analytics is read outside the transaction.
  const followers = read.goals.some((goal) => goal.measure === "followers") ? await readFollowers(organisationId!, read.analytics) : {};
  return json(finishGoals(read, followers));
});

/** POST: adds a goal. One that counts followers starts from what Analytics has now. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const on = body.measure === "followers" && (await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    await requireMarketing(tx);
    return analyticsOn(tx);
  }));
  const followers = on ? await readFollowers(String(body.organisationId), true) : {};
  const goalId = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveGoal(tx, null, body, { followers }));
  return json({ goalId }, { status: 201 });
});
