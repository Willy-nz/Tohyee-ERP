"use client";

import { useParams } from "next/navigation";
import { AdEditor } from "@/components/marketing/ad-editor";
import { MarketingPage } from "@/components/marketing/marketing-page";

/** One ad: its words and picture beside how it will look. */
export default function MarketingAdPage() {
  const { adId } = useParams<{ adId: string }>();
  return <MarketingPage>{(organisationId) => <AdEditor key={`${organisationId}:${adId}`} organisationId={organisationId} adId={adId} />}</MarketingPage>;
}
