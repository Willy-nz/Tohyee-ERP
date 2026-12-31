"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Empty, Notice } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type { WorkPhoto, WorkPhotoPage } from "@/lib/work-photos/types";
import styles from "./work-photos.module.css";

/** "Choose from work photos" for a report's picture (WPH8). */
export function WorkPhotoPicker({ organisationId, dashboardId, disabled, onPicked }: { organisationId: string; dashboardId: string; disabled?: boolean; onPicked: (image: { id: string }, name: string) => void | Promise<void> }) {
  const keep = async (photo: WorkPhoto) => {
    const { image } = await api<{ image: { id: string } }>(`/api/analytics/dashboards/${encodeURIComponent(dashboardId)}/images/work-photo`, { method: "POST", body: { organisationId, photoId: photo.id } });
    await onPicked(image, photo.name.replace(/\.[^.]+$/, ""));
  };
  return <WorkChooser organisationId={organisationId} kind="photo" label="Choose from work photos" disabled={disabled} onChoose={keep} />;
}

/** A button that opens what's in BooBooHome's Work folder, photos or videos, to choose one. Shows `unlinked` when no BooBooHome is linked. */
export function WorkChooser({ organisationId, kind, label, disabled, unlinked = null, onChoose }: { organisationId: string; kind: WorkPhoto["kind"]; label: string; disabled?: boolean; unlinked?: ReactNode; onChoose: (item: WorkPhoto) => Promise<void> }) {
  const first = useApiData<WorkPhotoPage>("/api/work-photos", { organisationId });
  const [open, setOpen] = useState(false);
  if (first.loading) return null;
  if (first.data?.linked === false) return unlinked;
  return (
    <>
      <p><Button size="small" variant="secondary" disabled={disabled} onClick={() => setOpen(true)}>{label}</Button></p>
      {open ? <Chooser organisationId={organisationId} kind={kind} label={label} first={first.data?.linked ? first.data : null} problem={first.error} onChoose={onChoose} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function Chooser({ organisationId, kind, label, first, problem, onChoose, onClose }: { organisationId: string; kind: WorkPhoto["kind"]; label: string; first: Extract<WorkPhotoPage, { linked: true }> | null; problem: string | null; onChoose: (item: WorkPhoto) => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<WorkPhoto[]>(first?.items ?? []);
  const [more, setMore] = useState(first?.more ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(problem ?? first?.problem ?? null);
  const photos = items.filter((item, index) => item.kind === kind && (kind === "video" || item.hasPicture) && items.findIndex((other) => other.id === item.id) === index);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  async function run(what: string, action: () => Promise<void>) {
    setBusy(what);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }
  const showMore = () =>
    run("more", async () => {
      const next = await api<WorkPhotoPage>("/api/work-photos", { query: { organisationId, before: more } });
      if (!next.linked) return;
      setItems((was) => [...was, ...next.items]);
      setMore(next.more);
    });
  const pick = (photo: WorkPhoto) =>
    run(photo.id, async () => {
      await onChoose(photo);
      dialog.current?.close();
    });

  return (
    <dialog ref={dialog} className={styles.viewer} aria-label={label} onClose={onClose}>
      <div className={styles.bar}>
        <strong>{kind === "video" ? "Work videos" : "Work photos"}</strong>
        <Button size="small" variant="secondary" onClick={() => dialog.current?.close()}>Close</Button>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={`${styles.grid} ${styles.choices}`}>
        {photos.map((photo) => (
          <button key={photo.id} type="button" className={styles.tile} disabled={busy !== null} aria-busy={busy === photo.id} aria-label={`Use ${photo.name}`} onClick={() => void pick(photo)}>
            {/* eslint-disable-next-line @next/next/no-img-element -- passed through from BooBooHome, signed in and already small */}
            {photo.hasPicture ? <img src={`/api/work-photos/${photo.id}?${new URLSearchParams({ organisationId, size: "small" })}`} alt="" loading="lazy" /> : <span className={styles.name}>{photo.name}</span>}
            {kind === "video" ? <span className={styles.play} aria-hidden="true">▶</span> : null}
          </button>
        ))}
      </div>
      {!photos.length && !error ? <Empty>{more ? "None in the newest ones. Show more to look further back." : `No ${kind}s in Work yet.`}</Empty> : null}
      {more ? <p className={styles.more}><Button variant="secondary" disabled={busy !== null} onClick={() => void showMore()}>Show more</Button></p> : null}
    </dialog>
  );
}
