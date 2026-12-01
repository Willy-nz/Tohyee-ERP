"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FarmHerdTests } from "@/components/farm-herd-tests";
import { FarmWorkspace } from "@/components/farm-workspace";
import { Page } from "@/components/ui";

/** Herd tests: each test day and every cow's result (HT3, HT6). `?farm=` opens a farm. */
function HerdTestsForLink() {
  const farm = useSearchParams().get("farm");
  return <FarmWorkspace title="Herd tests" linkedFarmId={farm}>{(context) => <FarmHerdTests {...context} />}</FarmWorkspace>;
}

export default function HerdTestsPage() {
  return (
    <Page>
      <Suspense fallback={null}>
        <HerdTestsForLink />
      </Suspense>
    </Page>
  );
}
