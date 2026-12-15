"use client";

import { RequireOrganisation } from "@/components/books";
import { WorkshopHeader } from "@/components/workshop-header";
import { Page } from "@/components/ui";
import { Workshop } from "@/components/workshop";

/** Workshop: made-to-order jobs by what each is waiting on, and the casting and plating batches (WK1-WK16). */
export default function WorkshopPage() {
  return (
    <Page>
      <WorkshopHeader />
      <RequireOrganisation>{(organisationId) => <Workshop key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
    </Page>
  );
}
