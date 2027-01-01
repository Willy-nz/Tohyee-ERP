"use client";

import { Library } from "@/components/marketing/library";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Library. */
export default function MarketingLibraryPage() {
  return <MarketingPage>{(organisationId) => <Library key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
