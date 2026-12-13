"use client";

import { useState } from "react";
import { useHydrated } from "@/components/hooks";
import { Button, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";

type Kind = "invoices" | "bills";
const common = ["Date", "Due", "Payment", "Custom fields"];

export function useDocumentList(organisationId: string, kind: Kind) {
  const { user } = useWorkspace();
  const storage = JSON.stringify(["tohyee.columns", user.id, organisationId, kind]);
  const hydrated = useHydrated();
  const [choice, setChoice] = useState<{ key:string; hidden:string[] } | null>(null);
  let hidden: string[] = [];
  if (choice?.key === storage) hidden = choice.hidden;
  else if (hydrated) {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storage) ?? "[]");
      if (Array.isArray(saved)) hidden = saved.filter(value => typeof value === "string");
    } catch { /* Storage can be unavailable in a private window. */ }
  }
  const visible = (name: string) => !hidden.includes(name);
  function save(columns: string[]) {
    setChoice({ key: storage, hidden: columns });
    try { localStorage.setItem(storage, JSON.stringify(columns)); } catch { /* Keep this tab's choices. */ }
  }
  const options = kind === "invoices" ? [...common, "Reference", "Salesperson"] : common;
  const controls = (
      <details>
        <summary>Columns{hidden.length ? ` (${hidden.length} hidden)` : ""}</summary>
        <div style={{display:"grid",gap:6,paddingBlock:8}}>
          {options.map(label => <label className={ui.checkbox} key={label}>
            <input type="checkbox" checked={visible(label)}
              onChange={event => save(event.target.checked ? hidden.filter(value => value !== label) : [...hidden, label])} />
            {label}
          </label>)}
          <Button variant="secondary" size="small" onClick={() => save([])}>Show all</Button>
        </div>
      </details>
  );
  return {controls, visible};
}
