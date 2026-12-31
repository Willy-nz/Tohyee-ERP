import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { readPostResult, resultContext } from "@/lib/marketing/post-results";

type Context = { params: Promise<{ postId: string }> };

/** GET: how a card's Instagram post did, or which post it might be (MKT24, MKT27). Changes nothing. */
export const GET = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  const found = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => resultContext(tx, postId));
  return json({ result: await readPostResult(found) });
});
