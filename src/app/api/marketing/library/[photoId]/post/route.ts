import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { ConflictError } from "@/lib/errors";
import { postFromLibrary, readForChange } from "@/lib/marketing/library";
import { oneInWork } from "@/lib/marketing/library-source";

type Context = { params: Promise<{ photoId: string }> };

/** POST { organisationId }: starts a post with this clip or picture (MKT46). It stays in BooBooHome. */
export const POST = route<Context>(async (request, context) => {
  const { photoId } = await context.params;
  const body = await readJson(request);
  const { target } = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => readForChange(tx, [photoId]));
  if (!target) throw new ConflictError("BooBooHome isn't linked.");
  const file = await oneInWork(target, photoId);
  return json({ post: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => postFromLibrary(tx, file)) }, { status: 201 });
});
