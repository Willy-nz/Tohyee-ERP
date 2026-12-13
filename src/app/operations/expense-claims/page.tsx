"use client";

import { useRouter } from "next/navigation";
import { OrganisationActions, RequireOrganisation } from "@/components/books";
import { ExpenseClaimList } from "@/components/expense-claims";
import { Button, Page, PageHeader } from "@/components/ui";

export default function ExpenseClaimsPage() {
  const router = useRouter();
  return (
    <Page>
      <PageHeader title="Expense claims" actions={
        <OrganisationActions>{({ can }) => can("bookkeeper") ? (
          <Button onClick={() => router.push("/operations/expense-claims/new")}>New expense claim</Button>
        ) : null}</OrganisationActions>
      } />
      <RequireOrganisation>{(organisationId) => <ExpenseClaimList key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
    </Page>
  );
}
