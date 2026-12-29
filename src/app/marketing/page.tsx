"use client";

import { MarketingHome } from "@/components/marketing/home";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing: what's on, what's coming up and how it's going. */
export default function MarketingHomePage() {
  return <MarketingPage>{(organisationId) => <MarketingHome key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
