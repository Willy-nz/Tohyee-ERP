"use client";

import { RequireOrganisation } from "@/components/books";
import { WorkshopHeader } from "@/components/workshop-header";
import { Page } from "@/components/ui";
import { Workshop } from "@/components/workshop";

/** Workshop, opened on set-up (the Workshop menu's link). */
export default function WorkshopSetUpPage() {
  return (
    <Page>
      <WorkshopHeader />
      <RequireOrganisation>{(organisationId) => <Workshop key={organisationId} organisationId={organisationId} view="setup" />}</RequireOrganisation>
    </Page>
  );
}
