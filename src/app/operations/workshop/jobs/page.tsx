"use client";

import { RequireOrganisation } from "@/components/books";
import { WorkshopHeader } from "@/components/workshop-header";
import { Page } from "@/components/ui";
import { Workshop } from "@/components/workshop";

/** Workshop, opened on the job list (the Workshop menu's link). */
export default function WorkshopJobsPage() {
  return (
    <Page>
      <WorkshopHeader />
      <RequireOrganisation>{(organisationId) => <Workshop key={organisationId} organisationId={organisationId} view="list" />}</RequireOrganisation>
    </Page>
  );
}
