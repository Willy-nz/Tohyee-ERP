"use client";

import { RequireOrganisation } from "@/components/books";
import { Page, PageHeader } from "@/components/ui";
import { Workshop } from "@/components/workshop";

/** Workshop: made-to-order jobs by what each is waiting on, and the casting and plating batches (WK1-WK16). */
export default function WorkshopPage() {
  return (
    <Page>
      <PageHeader title="Workshop" />
      <RequireOrganisation>{(organisationId) => <Workshop key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
    </Page>
  );
}
