import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listAds, saveAd } from "@/lib/marketing/ads";

/** GET: the ads, soonest planned first; `campaignId` for one campaign's (MKT4). */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const ads = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => listAds(tx, { campaignId: query.get("campaignId") }));
  return json({ ads });
});

/** POST: makes an ad: `name`, and any of its other fields. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const ad = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveAd(tx, null, body));
  return json({ ad }, { status: 201 });
});
