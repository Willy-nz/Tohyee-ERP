"use client";

import { use } from "react";
import { RequireOrganisation } from "@/components/books";
import { CastingNote } from "@/components/workshop-note";

/** The printable note that goes with a casting or plating batch (WKN1-WKN5). */
export default function BatchNotePage({ params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = use(params);
  return <RequireOrganisation>{(organisationId) => <CastingNote key={`${organisationId}:${batchId}`} organisationId={organisationId} batchId={batchId} />}</RequireOrganisation>;
}
