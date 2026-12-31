import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getPost, removePost, savePost } from "@/lib/marketing/posts";

type Context = { params: Promise<{ postId: string }> };

/** GET: one post, story or email. */
export const GET = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  const post = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getPost(tx, postId));
  return json({ post });
});

/** PATCH: changes what's sent; `version` is the one it was changed from (MKT20). */
export const PATCH = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  const body = await readJson(request);
  const post = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => savePost(tx, postId, body));
  return json({ post });
});

/** DELETE: removes it for good; the history keeps its words. */
export const DELETE = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => removePost(tx, postId));
  return json({ removed: true });
});
