"use client";

import { MarketingCalendar } from "@/components/marketing/calendar";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** Marketing › Calendar. */
export default function MarketingCalendarPage() {
  return <MarketingPage>{(organisationId) => <MarketingCalendar key={organisationId} organisationId={organisationId} />}</MarketingPage>;
}
