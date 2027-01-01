"use client";

import { GoalsScreen } from "@/components/marketing/hub-goals";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Goals. */
export default function MarketingGoalsPage() {
  return <MarketingPage>{(organisationId) => <GoalsScreen key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
