"use client";

import { Button, Notice } from "@/components/ui";
import type { DraftSlot } from "@/components/use-unsaved-form";

/** Says a form opened with what was being typed earlier, with a way back to a clean one. */
export function DraftNotice({ slot }: { slot: DraftSlot<unknown> }) {
  if (slot.restored === null) return null;
  return (
    <Notice tone="info">
      Not saved yet: this is what you typed earlier.{" "}
      <Button variant="secondary" size="small" onClick={slot.startAgain}>
        Start again
      </Button>
    </Notice>
  );
}
