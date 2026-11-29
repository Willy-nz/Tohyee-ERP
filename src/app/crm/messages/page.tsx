"use client";

import { RequireOrganisation } from "@/components/books";
import { RequireCrm } from "@/components/crm";
import { MessagesPage } from "@/components/crm-messages";
import { Page, PageHeader } from "@/components/ui";

export default function CrmMessagesPage() {
  return (
    <Page>
      <PageHeader title="Messages" />
      <RequireOrganisation>
        {(organisationId) => (
          <RequireCrm organisationId={organisationId}>
            <MessagesPage key={organisationId} organisationId={organisationId} />
          </RequireCrm>
        )}
      </RequireOrganisation>
    </Page>
  );
}
