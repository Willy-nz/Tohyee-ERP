import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { checkReviews, reviewsStatus } from "@/lib/marketing/reviews";

/** GET: whether a store is connected, and when Tohyee last looked in it for reviews (MKT42). */
export const GET = route(async (request) => json({ status: await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", reviewsStatus) }));

/** POST { organisationId }: looks for new reviews now and adds them. The store is read outside any transaction. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const { organisation, actor } = await withOrganisation(request, body.organisationId, "bookkeeper", async (_tx, { auth, membership }) => ({
    organisation: membership.organisation,
    actor: { userId: auth.user.id, email: auth.user.email, role: membership.role },
  }));
  return json({ result: await checkReviews(organisation, actor) });
});
