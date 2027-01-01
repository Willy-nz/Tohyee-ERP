import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getReadyToShare, makeSharePost } from "@/lib/marketing/ready-to-share";

/** GET: reviews and finished pieces that haven't been in a post (MKT44). */
export const GET = route(async (request) => json({ ready: await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getReadyToShare(tx)) }));

/** POST { organisationId, ideaId?, jobId? }: makes a post from a review, a finished piece or both. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  return json({ post: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => makeSharePost(tx, body)) }, { status: 201 });
});
