"use client";

import { LibrarySort } from "@/components/marketing/library-sort";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Library › Sort: one photo or clip at a time. */
export default function MarketingLibrarySortPage() {
  return <MarketingPage>{(organisationId) => <LibrarySort key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
