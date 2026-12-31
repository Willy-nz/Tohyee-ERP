import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { changeIdea, getIdea, removeIdea } from "@/lib/marketing/ideas";

type Context = { params: Promise<{ ideaId: string }> };

/** GET: one idea. */
export const GET = route<Context>(async (request, context) => {
  const { ideaId } = await context.params;
  const idea = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getIdea(tx, ideaId));
  return json({ idea });
});

/** PATCH: changes what's sent; `version` is the one it was changed from (MKT25). */
export const PATCH = route<Context>(async (request, context) => {
  const { ideaId } = await context.params;
  const body = await readJson(request);
  const idea = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => changeIdea(tx, ideaId, body));
  return json({ idea });
});

/** DELETE: removes it for good; posts made from it stay. */
export const DELETE = route<Context>(async (request, context) => {
  const { ideaId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => removeIdea(tx, ideaId));
  return json({ removed: true });
});
