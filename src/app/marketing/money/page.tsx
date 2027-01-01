"use client";

import { MoneyScreen } from "@/components/marketing/hub-money";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Money. */
export default function MarketingMoneyPage() {
  return <MarketingPage>{(organisationId) => <MoneyScreen key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
