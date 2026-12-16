"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { RequireOrganisation } from "@/components/books";
import { WorkshopHeader } from "@/components/workshop-header";
import { Page, ui } from "@/components/ui";
import { Workshop } from "@/components/workshop";

/** The job list; `?job=` opens that job, e.g. from its invoice (WKI1). */
function WorkshopJobs() {
  const job = useSearchParams().get("job");
  return <RequireOrganisation>{(organisationId) => <Workshop key={organisationId} organisationId={organisationId} view="list" job={job && /^\d+$/.test(job) ? job : null} />}</RequireOrganisation>;
}

/** Workshop, opened on the job list (the Workshop menu's link). */
export default function WorkshopJobsPage() {
  return (
    <Page>
      <WorkshopHeader />
      <Suspense fallback={<p className={ui.muted}>Loading…</p>}>
        <WorkshopJobs />
      </Suspense>
    </Page>
  );
}
