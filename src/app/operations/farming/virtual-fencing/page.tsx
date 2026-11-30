"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FarmVirtualFencing } from "@/components/farm-virtual-fencing";
import { FarmWorkspace } from "@/components/farm-workspace";
import { Page } from "@/components/ui";

/** Virtual fencing: the farm's openpasture, its collars, and sending paddock shapes (VF1-VF8). `?farm=` opens a farm. */
function VirtualFencingForLink() {
  const farm = useSearchParams().get("farm");
  return <FarmWorkspace title="Virtual fencing" linkedFarmId={farm}>{(context) => <FarmVirtualFencing {...context} />}</FarmWorkspace>;
}

export default function VirtualFencingPage() {
  return (
    <Page>
      <Suspense fallback={null}>
        <VirtualFencingForLink />
      </Suspense>
    </Page>
  );
}
