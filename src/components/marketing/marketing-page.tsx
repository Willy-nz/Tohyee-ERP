"use client";

import type { ReactNode } from "react";
import { RequireOrganisation } from "@/components/books";
import { useModules } from "@/components/modules";
import { Empty, Page } from "@/components/ui";
import { HubLook } from "./hub-look";

/** Every Marketing page: an organisation chosen, and Marketing on. */
export function MarketingPage({ children }: { children: (organisationId: string) => ReactNode }) {
  return (
    <Page>
      <RequireOrganisation>{(organisationId) => <WhileOn organisationId={organisationId}><HubLook organisationId={organisationId}>{children(organisationId)}</HubLook></WhileOn>}</RequireOrganisation>
    </Page>
  );
}

function WhileOn({ organisationId, children }: { organisationId: string; children: ReactNode }) {
  const modules = useModules(organisationId);
  if (!modules) return <p role="status">Loading…</p>;
  if (!modules.marketing) return <Empty picture="marketing">Marketing is turned off for this organisation. An admin can turn it on in Settings › Modules.</Empty>;
  return children;
}
