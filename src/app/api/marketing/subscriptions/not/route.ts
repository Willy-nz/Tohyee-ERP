import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { notSubscription } from "@/lib/marketing/subscriptions";

/** POST: a payee found in the bank (`bankWords`) isn't a subscription, so it isn't suggested again (MKT34). */
export const POST = route(async (request) => {
  const body = await readJson(request);
  await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => notSubscription(tx, body.bankWords));
  return json({ saved: true });
});
