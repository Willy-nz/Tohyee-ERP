"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FarmDairyAssessments } from "@/components/farm-dairy-assessments";
import { FarmWorkspace } from "@/components/farm-workspace";
import { Page } from "@/components/ui";

/** Dairy assessments: each yearly visit, what it found and what's still to put right (DA5, DA6). `?farm=` opens a farm. */
function DairyAssessmentsForLink() {
  const farm = useSearchParams().get("farm");
  return <FarmWorkspace title="Dairy assessments" linkedFarmId={farm}>{(context) => <FarmDairyAssessments {...context} />}</FarmWorkspace>;
}

export default function DairyAssessmentsPage() {
  return (
    <Page>
      <Suspense fallback={null}>
        <DairyAssessmentsForLink />
      </Suspense>
    </Page>
  );
}
