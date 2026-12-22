"use client";

import { BooksCheckScreen } from "@/components/books-check/books-check";
import { RequireOrganisation } from "@/components/books";
import { Page } from "@/components/ui";

export default function BooksCheckPage() {
  return (
    <Page>
      <RequireOrganisation>{(organisationId) => <BooksCheckScreen key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
    </Page>
  );
}
