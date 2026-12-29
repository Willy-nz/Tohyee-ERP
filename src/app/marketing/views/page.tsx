"use client";

import { Views } from "@/components/marketing/views";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Views. */
export default function MarketingViewsPage() {
  return <MarketingPage>{(organisationId) => <Views key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
