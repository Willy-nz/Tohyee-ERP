"use client";

import { Ads } from "@/components/marketing/ads";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Ads. */
export default function MarketingAdsPage() {
  return <MarketingPage>{(organisationId) => <Ads key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
