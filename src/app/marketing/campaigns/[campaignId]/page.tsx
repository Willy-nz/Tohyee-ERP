"use client";

import { useParams } from "next/navigation";
import { CampaignDetail } from "@/components/marketing/campaign-detail";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** One campaign: its plan, its ads and what it has cost. */
export default function MarketingCampaignPage() {
  const { campaignId } = useParams<{ campaignId: string }>();
  return <MarketingPage>{(organisationId) => <CampaignDetail key={`${organisationId}:${campaignId}`} organisationId={organisationId} campaignId={campaignId} />}</MarketingPage>;
}
