import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getAd, removeAd, saveAd } from "@/lib/marketing/ads";

type Context = { params: Promise<{ adId: string }> };

/** GET: one ad. */
export const GET = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const ad = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getAd(tx, adId));
  return json({ ad });
});

/** PATCH: changes what's sent; `version` is the one it was changed from (MKT5). */
export const PATCH = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const body = await readJson(request);
  const ad = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveAd(tx, adId, body));
  return json({ ad });
});

/** DELETE: removes an ad and its picture for good; the history keeps its words. */
export const DELETE = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => removeAd(tx, adId));
  return json({ removed: true });
});
