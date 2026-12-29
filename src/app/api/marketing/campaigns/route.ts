import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listMarketingCampaigns, saveMarketingCampaign } from "@/lib/marketing/campaigns";

/** GET: the campaigns, each with its plan and how many ads it has (MKT2). */
export const GET = route(async (request) => {
  const campaigns = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => listMarketingCampaigns(tx));
  return json({ campaigns });
});

/** POST: makes a campaign: `name`, and any of `goal`, `audience`, `message`, `startDate`, `endDate`, `budget`, `status`, `description`, `paid`. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const campaign = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveMarketingCampaign(tx, null, body));
  return json({ campaign }, { status: 201 });
});
