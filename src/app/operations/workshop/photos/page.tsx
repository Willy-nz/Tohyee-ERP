"use client";

import Link from "next/link";
import { RequireOrganisation } from "@/components/books";
import { AiFiles } from "@/components/ai-files";
import { useApiData } from "@/components/hooks";
import { Empty, Notice, Page, PageHeader } from "@/components/ui";

function WorkshopFiles({ organisationId }: { organisationId: string }) {
  const settings = useApiData<{ settings: { enabled: boolean } }>("/api/workshop/settings", { organisationId });
  if (settings.error) return <Notice tone="error">{settings.error}</Notice>;
  if (!settings.data) return <p role="status">Loading Workshop…</p>;
  if (!settings.data.settings.enabled) return <Empty>Workshop is turned off for this organisation.</Empty>;
  return <AiFiles organisationId={organisationId} workshop />;
}

export default function WorkshopPhotosPage() {
  return (
    <Page>
      <PageHeader title="Photos & files" actions={<Link href="/operations/workshop">Back to Workshop</Link>} />
      <RequireOrganisation>{(organisationId) => <WorkshopFiles key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
    </Page>
  );
}
