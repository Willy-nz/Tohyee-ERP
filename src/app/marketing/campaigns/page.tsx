"use client";

import { Campaigns } from "@/components/marketing/campaigns";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Campaigns. */
export default function MarketingCampaignsPage() {
  return <MarketingPage>{(organisationId) => <Campaigns key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
