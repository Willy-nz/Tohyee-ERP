import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getPostsAWeek, setPostsAWeek } from "@/lib/marketing/week";

/** GET: how many posts a week the organisation is after, or null (MKT37). */
export const GET = route(async (request) => json({ postsAWeek: await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getPostsAWeek(tx)) }));

/** PATCH: sets it (`postsAWeek`), or takes it off with null. */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  return json({ postsAWeek: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => setPostsAWeek(tx, body.postsAWeek ?? null)) });
});
