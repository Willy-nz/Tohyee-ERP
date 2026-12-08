"use client";

import { RequireOrganisation } from "@/components/books";
import { Page, PageHeader } from "@/components/ui";
import { Workshop } from "@/components/workshop";

/** Workshop, opened on set-up (the Workshop menu's link). */
export default function WorkshopSetUpPage() {
  return (
    <Page>
      <PageHeader title="Workshop" />
      <RequireOrganisation>{(organisationId) => <Workshop key={organisationId} organisationId={organisationId} view="setup" />}</RequireOrganisation>
    </Page>
  );
}
