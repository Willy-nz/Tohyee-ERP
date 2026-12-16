"use client";

import { ChevronDown, Columns3 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useHydrated } from "@/components/hooks";
import { Button, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";

import styles from "./document-list-controls.module.css";

export function DocumentToolbar({ children, save, columns }: { children?: ReactNode; save: ReactNode; columns: ReactNode }) {
  return (
    <div className={styles.toolbar}>
      <div className={styles.search}>{children}</div>
      {save}
      {columns}
    </div>
  );
}

function ColumnPicker({ children, count }: { children: ReactNode; count: number }) {
  const picker = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const el = picker.current;
    if (!el) return;
    function dismiss(event: Event) {
      if (el?.open && event.target instanceof Node && !el.contains(event.target)) el.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);
  return (
    <details ref={picker} className={styles.picker} onKeyDown={event => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.preventDefault();
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }}>
      <summary>
        <Columns3 size={16} aria-hidden="true" />
        Columns
        {count ? <span className={styles.count}>{count}<span className={styles.srOnly}> hidden</span></span> : null}
        <ChevronDown size={15} aria-hidden="true" />
      </summary>
      <div className={styles.options} role="group" aria-label="Visible columns">{children}</div>
    </details>
  );
}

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
    <ColumnPicker count={hidden.length}>
      {options.map(label => (
        <label className={ui.checkbox} key={label}>
          <input type="checkbox" checked={visible(label)}
            onChange={event => save(event.target.checked ? hidden.filter(value => value !== label) : [...hidden, label])} />
          {label}
        </label>
      ))}
      <Button variant="secondary" size="small" onClick={() => save([])}>Show all</Button>
    </ColumnPicker>
  );
  return { controls, visible };
}
