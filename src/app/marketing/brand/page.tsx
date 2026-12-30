"use client";

import { BrandPage } from "@/components/marketing/brand-page";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Your brand. */
export default function MarketingBrandPage() {
  return <MarketingPage>{(organisationId) => <BrandPage key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
