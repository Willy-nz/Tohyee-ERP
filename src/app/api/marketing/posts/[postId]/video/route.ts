import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { ConflictError } from "@/lib/errors";
import { getPost, setPostVideo } from "@/lib/marketing/posts";
import { workVideo } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";

type Context = { params: Promise<{ postId: string }> };

/** POST { organisationId, version, photoId }: uses a clip from BooBooHome's Work folder in it (MKT18). Only which one is kept: it plays from there. */
export const POST = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  const body = await readJson(request);
  const target = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    await getPost(tx, postId);
    return workPhotoTarget(tx);
  });
  if (!target) throw new ConflictError("No work photos are linked.");
  const video = await workVideo(target, body.photoId);
  const post = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => setPostVideo(tx, postId, body.version, video));
  return json({ post }, { status: 201 });
});

/** DELETE ?organisationId&version: takes the clip off. It stays in BooBooHome. */
export const DELETE = route<Context>(async (request, context) => {
  const { postId } = await context.params;
  const params = searchParams(request);
  const post = await withOrganisation(request, params.get("organisationId"), "bookkeeper", (tx) => setPostVideo(tx, postId, params.get("version"), null));
  return json({ post });
});
