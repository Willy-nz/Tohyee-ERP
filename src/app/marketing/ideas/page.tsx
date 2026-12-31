"use client";

import { Ideas } from "@/components/marketing/ideas";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Ideas. */
export default function MarketingIdeasPage() {
  return <MarketingPage>{(organisationId) => <Ideas key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
