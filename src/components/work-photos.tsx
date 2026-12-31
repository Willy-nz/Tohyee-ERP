"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useApiData } from "@/components/hooks";
import { Button, Card, Empty, Field, Notice, PageHeader } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import type { WorkPhoto, WorkPhotoPage } from "@/lib/work-photos/types";
import styles from "./work-photos.module.css";

type Only = "" | WorkPhoto["kind"];
const month = (iso: string) => new Date(iso).toLocaleDateString("en-NZ", { month: "long", year: "numeric" });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" });

export function WorkPhotos({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const confirm = useConfirm();
  const first = useApiData<WorkPhotoPage>("/api/work-photos", { organisationId });
  const [later, setLater] = useState<{ items: WorkPhoto[]; more: string | null } | null>(null);
  const [only, setOnly] = useState<Only>("");
  const [open, setOpen] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const page = first.data?.linked ? first.data : null;
  const all = [...(page?.items ?? []), ...(later?.items ?? [])].filter((item, index, list) => list.findIndex((other) => other.id === item.id) === index);
  const items = all.filter((item) => !only || item.kind === only);
  const more = later ? later.more : (page?.more ?? null);
  const admin = can("admin");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  const showMore = () =>
    run(async () => {
      const next = await api<WorkPhotoPage>("/api/work-photos", { query: { organisationId, before: more } });
      if (next.linked) setLater((was) => ({ items: [...(was?.items ?? []), ...next.items], more: next.more }));
    });
  const start = () => {
    setLinking(false);
    setLater(null);
    first.reload();
  };
  const unlink = async () => {
    if (!(await confirm("Stop showing BooBooHome's Work folder here? Nothing is deleted.", { confirmLabel: "Unlink" }))) return;
    await run(async () => {
      await api("/api/work-photos/link", { method: "DELETE", query: { organisationId } });
      start();
    });
  };
  const address = useCallback((item: WorkPhoto, size: "small" | "large" | "original", download = false) => `/api/work-photos/${item.id}?${new URLSearchParams({ organisationId, size, ...(download ? { download: "1" } : {}) })}`, [organisationId]);

  const months: Array<{ name: string; items: WorkPhoto[] }> = [];
  for (const item of items) {
    const name = month(item.takenAt);
    if (months.at(-1)?.name === name) months.at(-1)!.items.push(item);
    else months.push({ name, items: [item] });
  }
  const at = items.findIndex((item) => item.id === open);

  return (
    <>
      <PageHeader
        title="Work photos"
        actions={
          admin && (page || first.error) ? (
            <>
              <Button variant="secondary" onClick={() => setLinking((value) => !value)}>Change link</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void unlink()}>Unlink</Button>
            </>
          ) : null
        }
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {first.error ? <Notice tone="error">{first.error}</Notice> : null}
      {page?.problem ? <Notice tone="warning">{page.problem}</Notice> : null}
      {first.loading ? <p role="status">Loading photos…</p> : null}
      {admin && (linking || first.data?.linked === false) ? <LinkForm organisationId={organisationId} onLinked={start} /> : null}
      {!admin && first.data?.linked === false ? <Empty>No photos linked yet. An owner or admin can link BooBooHome.</Empty> : null}
      {page ? (
        <div className={styles.filter} role="group" aria-label="Show">
          {([["", "All"], ["photo", "Photos"], ["video", "Videos"]] as Array<[Only, string]>).map(([value, label]) => (
            <Button key={label} size="small" variant="secondary" aria-pressed={only === value} onClick={() => setOnly(value)}>
              {label}
            </Button>
          ))}
        </div>
      ) : null}
      {page && !items.length ? <Empty>{more ? "None in the newest ones. Show more to look further back." : "Nothing here yet. In BooBooHome, add photos or videos and choose Work."}</Empty> : null}
      {months.map((group) => (
        <section key={group.items[0].id}>
          <h2 className={styles.month}>{group.name}</h2>
          <div className={styles.grid}>
            {group.items.map((item) => (
              <button key={item.id} type="button" className={styles.tile} onClick={() => setOpen(item.id)} aria-label={`${item.kind === "video" ? "Video" : "Photo"} ${item.name}, ${day(item.takenAt)}`}>
                <Picture src={item.hasPicture ? address(item, "small") : null} name={item.name} />
                {item.kind === "video" ? <span className={styles.play} aria-hidden="true">▶</span> : null}
              </button>
            ))}
          </div>
        </section>
      ))}
      {more ? <p className={styles.more}><Button variant="secondary" disabled={busy} onClick={() => void showMore()}>Show more</Button></p> : null}
      {at >= 0 ? <Viewer items={items} at={at} address={address} onGo={setOpen} /> : null}
    </>
  );
}

/** A small picture, or the file's name when there isn't one that shows. */
function Picture({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className={styles.name}>{name}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- passed through from BooBooHome, signed in and already small
  return <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

function Viewer({ items, at, address, onGo }: { items: WorkPhoto[]; at: number; address: (item: WorkPhoto, size: "small" | "large" | "original", download?: boolean) => string; onGo: (id: string | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const item = items[at];
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const go = (step: number) => {
    const next = items[at + step];
    if (next) onGo(next.id);
  };
  return (
    <dialog
      ref={dialog}
      className={styles.viewer}
      aria-label={item.name}
      onClose={() => onGo(null)}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLVideoElement) return;
        if (event.key === "ArrowLeft") go(-1);
        if (event.key === "ArrowRight") go(1);
      }}
    >
      <div className={styles.bar}>
        <strong>{day(item.takenAt)}</strong>
        <Button size="small" variant="secondary" onClick={() => dialog.current?.close()}>Close</Button>
      </div>
      <div className={styles.stage}>
        {failed === item.id ? (
          <p>This one can&apos;t be shown here. Download it to open it.</p>
        ) : item.kind === "video" ? (
          <video key={item.id} src={address(item, "original")} poster={item.hasPicture ? address(item, "small") : undefined} controls playsInline preload="metadata" onError={() => setFailed(item.id)} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- passed through from BooBooHome
          <img key={item.id} src={address(item, "large")} alt={item.name} onError={() => setFailed(item.id)} />
        )}
      </div>
      <div className={styles.bar}>
        <Button size="small" variant="secondary" disabled={at === 0} onClick={() => go(-1)}>Newer</Button>
        <a href={address(item, "original", true)} download={item.name}>Download</a>
        <Button size="small" variant="secondary" disabled={at === items.length - 1} onClick={() => go(1)}>Older</Button>
      </div>
    </dialog>
  );
}

/** Also on Analytics › Data sources. */
export function LinkForm({ organisationId, onLinked }: { organisationId: string; onLinked: () => void }) {
  const [address, setAddress] = useState("http://localhost:8099");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/work-photos/link", { method: "POST", body: { organisationId, address, key } });
      onLinked();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };
  return (
    <Card title="Link BooBooHome">
      <Notice>People in this organisation, and any AI they connect, will see the Work folder. Farm staff and report viewers won&apos;t. Personal photos are never shared.</Notice>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <Field label="Key" hint="In BooBooHome: More, then Work photos in Tohyee">
          <input type="password" value={key} required autoComplete="off" onChange={(event) => setKey(event.target.value)} />
        </Field>
        <Field label="BooBooHome's address" hint="Leave this if it's on the same computer as Tohyee">
          <input type="url" value={address} required autoComplete="off" onChange={(event) => setAddress(event.target.value)} />
        </Field>
        <Button type="submit" disabled={busy}>{busy ? "Linking…" : "Link"}</Button>
      </form>
    </Card>
  );
}
