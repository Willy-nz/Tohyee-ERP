"use client";

import { KitsScreen } from "@/components/marketing/kits";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Kits to follow up. */
export default function MarketingKitsPage() {
  return <MarketingPage>{(organisationId) => <KitsScreen key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
