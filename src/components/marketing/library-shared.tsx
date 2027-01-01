"use client";

import { EyeOff, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Empty, Field, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api } from "@/lib/client/api";
import { AI_BATCH, FOLDER_LIMIT, type LibraryChange, type LibraryItem, type LibraryPage } from "@/lib/marketing/library-rules";
import { AiDialog, SendToAi } from "./ai-brief";
import styles from "./library.module.css";
import shared from "./marketing.module.css";

/** A file, passed through Tohyee from BooBooHome's Work folder; never BooBooHome's own address. */
export const fileUrl = (organisationId: string, id: string, size: "small" | "large" | "original", download = false) => `/api/work-photos/${id}?${new URLSearchParams({ organisationId, size, ...(download ? { download: "1" } : {}) })}`;

/** Saves what a person decided: all of it or none. Answers with each one's new version. */
export const saveLibrary = async (organisationId: string, changes: LibraryChange[]) => (await api<{ saved: Array<{ id: string; version: number }> }>("/api/marketing/library", { method: "POST", body: { organisationId, changes } })).saved;

/** What's on a tile: the small picture, or the name when there isn't one. */
export function Thumb({ organisationId, item }: { organisationId: string; item: LibraryItem }) {
  const [failed, setFailed] = useState(false);
  return (
    <>
      {item.hasPicture && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- passed through from BooBooHome, signed in and already small
        <img src={fileUrl(organisationId, item.id, "small")} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : (
        <span className={styles.noPicture}>{item.name}</span>
      )}
      {item.kind === "video" ? <span className={styles.clip} aria-hidden="true"><Play size={14} fill="currentColor" /></span> : null}
      {item.missing ? <span className={styles.mark}>Missing</span> : item.choice === "no" ? <span className={styles.mark}><EyeOff size={12} aria-hidden="true" /> Left out</span> : null}
    </>
  );
}

export const itemLabel = (item: LibraryItem) => `${item.kind === "video" ? "Clip" : "Photo"}: ${item.about || item.name}`;

/** A folder to file under, or a new one. */
export function FolderField({ label, folders, value, none, onChange }: { label: string; folders: string[]; value: string; none: string; onChange: (value: string) => void }) {
  const [adding, setAdding] = useState(false);
  if (adding) return <Field label="New folder"><input autoFocus maxLength={FOLDER_LIMIT} value={value} onChange={(event) => onChange(event.target.value)} /></Field>;
  return (
    <Field label={label}>
      <select
        value={value}
        onChange={(event) => {
          const added = event.target.value === "+";
          setAdding(added);
          onChange(added ? "" : event.target.value);
        }}
      >
        <option value="">{none}</option>
        {[...new Set(value ? [...folders, value] : folders)].map((name) => <option key={name}>{name}</option>)}
        <option value="+">New folder…</option>
      </select>
    </Field>
  );
}

export function NotLinked() {
  return <Empty picture="marketing">No photos yet. <Link href="/operations/work-photos">Link BooBooHome</Link> to see its Work folder here.</Empty>;
}

/** What to ask the person's own AI for a first pass (MKT47). It names tools, never what's in the library. */
export const libraryBrief = (organisation: string) =>
  [
    `Use Tohyee, organisation "${organisation}". Help me sort my photos and clips.`,
    `Get up to ${AI_BATCH} with list_marketing_library (show: to_suggest). Look at each one with get_work_photo, then save your suggestions with suggest_marketing_library: keep or leave out, a folder, a few tags, what it shows and why. If two are nearly the same, say which is better with sameAs.`,
    "Suggest leaving out anything that shows a child's face, and say that's why, so I can decide. Never say or guess who a person is.",
    "Only suggest: I'll agree or change them in Tohyee. Then tell me how many you did and how many are left.",
  ].join("\n\n");

export function SortWithAiButton() {
  const { current } = useWorkspace();
  return (
    <AiDialog button="Sort with AI" label="Sort with your AI">
      <div className={ui.stack}>
        <h2>Sort with your AI</h2>
        <p className={shared.quiet}>It suggests for {AI_BATCH} at a time. You decide.</p>
        <SendToAi brief={libraryBrief(current?.displayName ?? "")} />
      </div>
    </AiDialog>
  );
}

/** For Marketing's home page: how many are waiting to be sorted. Nothing when there are none, or no BooBooHome. */
export function LibraryCard({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const page = useApiData<LibraryPage>(can("bookkeeper") ? "/api/marketing/library" : null, { organisationId, show: "unsorted", limit: 1 }).data;
  if (!page?.linked || !page.counts.unsorted) return null;
  return (
    <Link href="/marketing/library/sort" className={shared.pulseCard}>
      <span className={shared.pulseLabel}>Photos and clips to sort</span>
      <strong className={shared.pulseValue}>{page.counts.unsorted}</strong>
    </Link>
  );
}
