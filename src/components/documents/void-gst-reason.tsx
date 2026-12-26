"use client";

import { Field } from "@/components/ui";
import type { VoidGstReason } from "@/lib/documents/opening-void";

/** Whether voiding this document has to say what happens to its GST: only an opening one with GST (IM29). */
export function needsVoidGstReason(document: { isOpeningBalance: boolean; taxTotal: string }): boolean {
  return document.isOpeningBalance && !/^0*(\.0*)?$/.test(document.taxTotal);
}

/** Why an opening invoice or bill is voided, which decides its GST. */
export function VoidGstReasonField({ value, onChange }: { value: VoidGstReason | ""; onChange: (value: VoidGstReason | "") => void }) {
  return (
    <Field label="Why?">
      <select value={value} onChange={(event) => onChange(event.target.value as VoidGstReason | "")} required>
        <option value="">Choose…</option>
        <option value="entered_by_mistake">Entered by mistake (no GST change)</option>
        <option value="supply_cancelled">Supply cancelled (correct its GST)</option>
      </select>
    </Field>
  );
}
