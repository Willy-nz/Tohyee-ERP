import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { removeSubscription, saveSubscription } from "@/lib/marketing/subscriptions";

type Context = { params: Promise<{ subscriptionId: string }> };

/** PATCH: changes what's sent; `ended` says it has stopped. */
export const PATCH = route<Context>(async (request, context) => {
  const { subscriptionId } = await context.params;
  const body = await readJson(request);
  return json({ subscription: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveSubscription(tx, subscriptionId, body)) });
});

/** DELETE: takes it off the list for good. */
export const DELETE = route<Context>(async (request, context) => {
  const { subscriptionId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => removeSubscription(tx, subscriptionId));
  return json({ removed: true });
});
