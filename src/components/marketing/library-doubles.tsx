"use client";

import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Empty, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { errorMessage } from "@/lib/client/api";
import type { LibraryChange, LibraryItem } from "@/lib/marketing/library-rules";
import { itemLabel, saveLibrary, Thumb } from "./library-shared";
import styles from "./library.module.css";
import shared from "./marketing.module.css";

/** Likely doubles, a group at a time: pick the one to keep (MKT48). */
export function LibraryDoubles({ organisationId, onChanged }: { organisationId: string; onChanged: () => void }) {
  const { can } = useWorkspace();
  const found = useApiData<{ groups: LibraryItem[][]; total: number }>("/api/marketing/library/doubles", { organisationId });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<LibraryChange[] | null>(null);
  async function save(changes: LibraryChange[], back: LibraryItem[] | null) {
    setBusy(true);
    setError(null);
    try {
      const saved = new Map((await saveLibrary(organisationId, changes)).map(({ id, version }) => [id, version]));
      setUndo(back?.map(({ id, choice }) => ({ id, choice, version: saved.get(id) })) ?? null);
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      found.reload();
      setBusy(false);
    }
  }
  const settle = (group: LibraryItem[], kept: LibraryItem | null) => void save(group.map(({ id, version }) => ({ id, version, choice: !kept || kept.id === id ? "keep" : "no" })), group);
  if (found.error) return <Notice tone="error">{found.error}</Notice>;
  if (!found.data) return <p role="status">Loading…</p>;
  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {undo ? <div className={shared.inline} role="status">Saved. <Button variant="secondary" size="small" disabled={busy} onClick={() => void save(undo, null)}>Undo</Button></div> : null}
      {!found.data.groups.length ? <Empty>No likely doubles.</Empty> : null}
      {found.data.groups.map((group) => (
        <section key={group[0].id} className={styles.group} aria-label="Likely doubles">
          <div className={styles.grid}>
            {group.map((item) => (
              <button key={item.id} type="button" className={styles.tile} disabled={busy || !can("bookkeeper")} aria-label={`Keep only this one. ${itemLabel(item)}`} onClick={() => settle(group, item)}>
                <Thumb organisationId={organisationId} item={item} />
              </button>
            ))}
          </div>
          {can("bookkeeper") ? <div className={shared.inline}><strong>Tap the one to keep</strong><Button variant="secondary" size="small" disabled={busy} onClick={() => settle(group, null)}>Keep them all</Button></div> : null}
        </section>
      ))}
      {found.data.total > found.data.groups.length ? <p className={shared.quiet}>{found.data.total - found.data.groups.length} more after these.</p> : null}
    </>
  );
}
