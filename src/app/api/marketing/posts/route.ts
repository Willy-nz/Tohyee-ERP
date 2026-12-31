import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listPosts, savePost } from "@/lib/marketing/posts";

/** GET: everyday content, soonest planned first; `from`, `to` and `campaignId` narrow it (MKT19). */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const posts = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => listPosts(tx, { campaignId: query.get("campaignId"), from: query.get("from"), to: query.get("to") }));
  return json({ posts });
});

/** POST: makes one: `title`, `type` and any of its other fields. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const post = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => savePost(tx, null, body));
  return json({ post }, { status: 201 });
});
