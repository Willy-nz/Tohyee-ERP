import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { againContext, readAgain, makeAgain } from "@/lib/marketing/reuse";

type Context = { params: Promise<{ postId: string }> };

/** GET: what a post was made from, what was made from it, and how its trial reels compare (MKT40, MKT41). Changes nothing. */
export const GET = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  const found = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => againContext(tx, postId));
  return json({ again: await readAgain(found) });
});

/** POST: makes posts from this one: `channels` (kinds), `months` (later goes) or `hook` (a trial reel). One that's there already is given back, not made twice. */
export const POST = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  const body = await readJson(request);
  return json(await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => makeAgain(tx, postId, body)), { status: 201 });
});
