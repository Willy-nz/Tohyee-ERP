import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { roleAtLeast } from "@/lib/auth/roles";
import { listSubscriptions, saveSubscription, suggestSubscriptions } from "@/lib/marketing/subscriptions";

/** GET: subscriptions and what they come to, with ones found in the bank for whoever can say yes or no to them (MKT34). */
export const GET = route(async (request) =>
  json(
    await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", async (tx, { membership }) => ({
      ...(await listSubscriptions(tx)),
      found: roleAtLeast(membership.role, "bookkeeper") ? await suggestSubscriptions(tx) : [],
    })),
  ),
);

/** POST: adds one; `bankWords` when it was found in the bank. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  return json({ subscription: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveSubscription(tx, null, body)) }, { status: 201 });
});
