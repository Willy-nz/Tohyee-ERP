"use client";

import { RequireOrganisation } from "@/components/books";
import { SharedCalendar } from "@/components/shared-calendar";
import { Page } from "@/components/ui";

/** The calendar everyone in the organisation shares, and the screens that show it (SC1-SC9). */
export default function SharedCalendarPage() {
  return (
    <Page>
      <RequireOrganisation>{(organisationId) => <SharedCalendar key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
    </Page>
  );
}
