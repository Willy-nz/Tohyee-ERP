"use client";

import { Working } from "@/components/marketing/working";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › What's working. */
export default function MarketingWorkingPage() {
  return <MarketingPage>{(organisationId) => <Working key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
