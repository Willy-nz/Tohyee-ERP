"use client";

import { RequireOrganisation } from "@/components/books";
import { CrmHomePage, RequireCrm } from "@/components/crm";
import { Page } from "@/components/ui";

export default function CrmHome() {
  return (
    <Page>
      <RequireOrganisation>
        {(organisationId) => (
          <RequireCrm organisationId={organisationId}>
            <CrmHomePage key={organisationId} organisationId={organisationId} />
          </RequireCrm>
        )}
      </RequireOrganisation>
    </Page>
  );
}
