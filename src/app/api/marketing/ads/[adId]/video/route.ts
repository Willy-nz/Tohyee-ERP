import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { ConflictError } from "@/lib/errors";
import { getAd, setAdVideo } from "@/lib/marketing/ads";
import { workVideo } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";

type Context = { params: Promise<{ adId: string }> };

/** POST { organisationId, version, photoId }: uses a clip from BooBooHome's Work folder in the ad (MKT18). Only which one is kept: it plays from there. */
export const POST = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const body = await readJson(request);
  const target = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    await getAd(tx, adId);
    return workPhotoTarget(tx);
  });
  if (!target) throw new ConflictError("No work photos are linked.");
  const video = await workVideo(target, body.photoId);
  const ad = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => setAdVideo(tx, adId, body.version, video));
  return json({ ad }, { status: 201 });
});

/** DELETE ?organisationId&version: takes the clip off the ad. It stays in BooBooHome. */
export const DELETE = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const params = searchParams(request);
  const ad = await withOrganisation(request, params.get("organisationId"), "bookkeeper", (tx) => setAdVideo(tx, adId, params.get("version"), null));
  return json({ ad });
});
