import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { answerMatch, matchSurePosts, readLinkedPost, readOnePost, undoMatch } from "@/lib/marketing/post-results";
import { getPost } from "@/lib/marketing/posts";

type Context = { params: Promise<{ postId: string }> };

/** POST { organisationId, instagramId, yes }: a person says whether a post is this card (MKT24). `link` is the address of one they pasted. Without either, Tohyee links the ones it's sure of, as itself. */
export const POST = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  const body = await readJson(request);
  const organisation = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx, { membership }) => {
    await getPost(tx, postId);
    return membership.organisation;
  });
  if (body.link !== undefined) {
    const linked = await readLinkedPost(organisation.id, body.link);
    return json({ post: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => answerMatch(tx, postId, linked, true, { version: body.version, byLink: true })) });
  }
  if (body.instagramId === undefined) {
    await matchSurePosts(organisation);
    return json({ post: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => getPost(tx, postId)) });
  }
  const found = await readOnePost(organisation.id, body.instagramId);
  return json({ post: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => answerMatch(tx, postId, found, body.yes, { version: body.version })) });
});

/** DELETE ?organisationId: undoes the match. */
export const DELETE = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  return json({ post: await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => undoMatch(tx, postId)) });
});
