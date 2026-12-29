import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { copyAd } from "@/lib/marketing/ads";

type Context = { params: Promise<{ adId: string }> };

/** POST: another ad like this one, picture and all (MKT17). */
export const POST = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const body = await readJson(request);
  const ad = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => copyAd(tx, adId, {}));
  return json({ ad }, { status: 201 });
});
