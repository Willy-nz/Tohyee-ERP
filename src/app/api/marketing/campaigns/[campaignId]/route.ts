import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listAds } from "@/lib/marketing/ads";
import { getMarketingCampaign, saveMarketingCampaign } from "@/lib/marketing/campaigns";
import { analyticsOn, readCampaignSpend } from "@/lib/marketing/figures";

type Context = { params: Promise<{ campaignId: string }> };

/** GET: one campaign, its ads, and what its paid campaigns have cost so far (MKT3, MKT9). */
export const GET = route<Context>(async (request, context) => {
  const { campaignId } = await context.params;
  const loaded = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", async (tx) => {
    const campaign = await getMarketingCampaign(tx, campaignId);
    return { organisationId: tx.organisationId, on: await analyticsOn(tx), baseCurrency: tx.baseCurrency, campaign, ads: await listAds(tx, { campaignId: campaign.id }) };
  });
  const spend = await readCampaignSpend(loaded.organisationId, loaded.on, loaded.campaign.paid);
  return json({ campaign: loaded.campaign, ads: loaded.ads, baseCurrency: loaded.baseCurrency, analyticsOn: loaded.on, spend });
});

/** PATCH: changes what's sent; `paid` is the whole list of paid campaigns that count towards it. */
export const PATCH = route<Context>(async (request, context) => {
  const { campaignId } = await context.params;
  const body = await readJson(request);
  const campaign = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveMarketingCampaign(tx, campaignId, body));
  return json({ campaign });
});
