import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { fileResponse, readUploadForm, requireFormFile } from "@/lib/api/upload";
import { readAdPicture, setAdPicture } from "@/lib/marketing/ads";

type Context = { params: Promise<{ adId: string }> };

/** GET: the picture behind an ad, as it was added. */
export const GET = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const picture = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => readAdPicture(tx, adId));
  return fileResponse({ fileName: `ad-${adId}`, ...picture }, false);
});

/** POST (multipart form): `file`, a JPG or PNG that takes the place of the ad's picture (MKT6). */
export const POST = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const form = await readUploadForm(request);
  const file = await requireFormFile(form);
  const ad = await withOrganisation(request, form.get("organisationId"), "bookkeeper", (tx) => setAdPicture(tx, adId, file));
  return json({ ad }, { status: 201 });
});
