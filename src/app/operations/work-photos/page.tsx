"use client";

import { RequireOrganisation } from "@/components/books";
import { Page } from "@/components/ui";
import { WorkPhotos } from "@/components/work-photos";

/** The photos and videos in a linked BooBooHome's Work folder (WPH1-WPH6). */
export default function WorkPhotosPage() {
  return (
    <Page>
      <RequireOrganisation>{(organisationId) => <WorkPhotos key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
    </Page>
  );
}
