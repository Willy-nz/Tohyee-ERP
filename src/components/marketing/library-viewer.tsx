"use client";

import { ChevronLeft, ChevronRight, Download, ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { Button, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import { ABOUT_LIMIT, ASK_FIRST_FOLDERS, type LibraryChange, type LibraryItem } from "@/lib/marketing/library-rules";
import { POST_STATUS_WORDS, type PostStatus } from "@/lib/marketing/content-rules";
import type { Post } from "@/lib/marketing/posts";
import { FolderField, fileUrl, itemLabel } from "./library-shared";
import styles from "./library.module.css";
import shared from "./marketing.module.css";

const ownDay = (iso: string) => {
  const day = new Date(iso);
  return formatDate(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`);
};

/** One photo or clip, large, with what was said about it (MKT46). */
export function LibraryViewer({ organisationId, items, at, folders, onGo, onSave }: { organisationId: string; items: LibraryItem[]; at: number; folders: string[]; onGo: (id: string | null) => void; onSave: (changes: LibraryChange[]) => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const unsaved = useRef(false);
  const confirm = useConfirm();
  const item = items[at];
  async function leave(then: () => void) {
    if (unsaved.current && !(await confirm("What you typed isn't saved.", { title: "Leave without saving?", confirmLabel: "Leave" }))) return;
    unsaved.current = false;
    then();
  }
  const close = () => void leave(() => dialog.current?.close());
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  return (
    <dialog ref={dialog} className={styles.viewer} aria-label={itemLabel(item)} onCancel={(event) => { event.preventDefault(); close(); }} onClose={() => onGo(null)}>
      <div className={shared.between}>
        <div className={shared.inline}>
          <Button variant="secondary" size="small" disabled={at === 0} aria-label="Newer" onClick={() => void leave(() => onGo(items[at - 1].id))}><ChevronLeft size={18} aria-hidden="true" /></Button>
          <Button variant="secondary" size="small" disabled={at === items.length - 1} aria-label="Older" onClick={() => void leave(() => onGo(items[at + 1].id))}><ChevronRight size={18} aria-hidden="true" /></Button>
        </div>
        <Button variant="secondary" size="small" aria-label="Close" onClick={close}><X size={18} aria-hidden="true" /></Button>
      </div>
      <div className={styles.viewerParts}>
        <Large key={item.id} organisationId={organisationId} item={item} />
        <About key={`${item.id} ${item.version}`} organisationId={organisationId} item={item} folders={folders} onSave={onSave} onUnsaved={(yes) => { unsaved.current = yes; }} />
      </div>
    </dialog>
  );
}

function Large({ organisationId, item }: { organisationId: string; item: LibraryItem }) {
  const [failed, setFailed] = useState(false);
  if (item.missing) return <div className={styles.stage}><p>This isn&apos;t in BooBooHome&apos;s Work folder any more.</p></div>;
  return (
    <div className={styles.stage}>
      {failed ? (
        <p>This one can&apos;t be shown here. Download it to open it.</p>
      ) : item.kind === "video" ? (
        <video src={fileUrl(organisationId, item.id, "original")} poster={item.hasPicture ? fileUrl(organisationId, item.id, "small") : undefined} controls playsInline preload="metadata" onError={() => setFailed(true)} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- passed through from BooBooHome
        <img src={fileUrl(organisationId, item.id, "large")} alt={item.about || item.name} onError={() => setFailed(true)} />
      )}
    </div>
  );
}

function About({ organisationId, item, folders, onSave, onUnsaved }: { organisationId: string; item: LibraryItem; folders: string[]; onSave: (changes: LibraryChange[]) => Promise<void>; onUnsaved: (yes: boolean) => void }) {
  const confirm = useConfirm();
  const { can } = useWorkspace();
  const router = useRouter();
  const edit = can("bookkeeper");
  const first = { folder: item.folder ?? "", tags: item.tags.join(", "), about: item.about };
  const [form, setForm] = useState(first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form, value: string) => setForm((now) => ({ ...now, [key]: value }));
  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  const save = (event: FormEvent) => {
    event.preventDefault();
    const { folder, tags, about } = form;
    void run(() =>
      onSave([{ id: item.id, version: item.version, ...(folder.trim() !== first.folder ? { folder } : {}), ...(tags !== first.tags ? { tags: tags.split(",") } : {}), ...(about !== first.about ? { about } : {}) }]),
    );
  };
  async function use() {
    if (ASK_FIRST_FOLDERS.includes(item.folder ?? "") && !(await confirm("It's a customer's. Ask them before you share it.", { title: "Ask first", confirmLabel: "Make the post" }))) return;
    await run(async () => {
      const { post } = await api<{ post: Post }>(`/api/marketing/library/${item.id}/post`, { method: "POST", body: { organisationId } });
      router.push(`/marketing/posts/${post.id}`);
    });
  }
  const choose = (choice: "keep" | "no") => void run(() => onSave([{ id: item.id, version: item.version, choice }]));
  const changed = (Object.keys(form) as Array<keyof typeof form>).some((key) => form[key] !== first[key]);
  useEffect(() => onUnsaved(changed));
  return (
    <div className={ui.stack}>
      <div>
        <strong className={styles.name}>{item.name}</strong>
        <p className={`${shared.quiet} ${styles.line}`}>{[item.takenAt.startsWith("1970-01-01") ? "" : ownDay(item.takenAt), item.bytes ? `${Math.max(0.1, Math.round(item.bytes / 100_000) / 10)} MB` : ""].filter(Boolean).join(" · ")}</p>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {edit ? (
        <form className={ui.stack} onSubmit={save}>
          <FolderField label="Folder" folders={folders} value={form.folder} none="No folder" onChange={(folder) => set("folder", folder)} />
          <Field label="What it shows"><textarea rows={2} maxLength={ABOUT_LIMIT} value={form.about} onChange={(event) => set("about", event.target.value)} /></Field>
          <Field label="Tags"><input value={form.tags} placeholder="mug, glaze" onChange={(event) => set("tags", event.target.value)} /></Field>
          {changed ? <div className={ui.actions}><Button type="submit" disabled={busy}>Save</Button></div> : null}
        </form>
      ) : (
        <p>{[item.folder, item.about, item.tags.join(", ")].filter(Boolean).join(" · ") || "Nothing said about it yet."}</p>
      )}
      {item.usedIn.length ? (
        <div>
          <strong>Used in</strong>
          <ul className={styles.uses}>{item.usedIn.map((use) => <li key={use.postId}><Link href={`/marketing/posts/${use.postId}`}>{use.title}</Link> <span className={shared.quiet}>{POST_STATUS_WORDS[use.status as PostStatus]}</span></li>)}</ul>
        </div>
      ) : null}
      <div className={ui.actions}>
        {edit && !item.missing ? <Button variant={changed ? "secondary" : "primary"} disabled={busy || changed} onClick={() => void use()}>Use in a post</Button> : null}
        {edit ? <Button variant="secondary" disabled={busy || changed} onClick={() => choose(item.choice === "no" ? "keep" : "no")}>{item.choice === "no" ? "Put it back" : "Leave it out"}</Button> : null}
        {!item.missing ? (
          <>
            <a className={`${ui.button} ${ui.secondary}`} href={fileUrl(organisationId, item.id, "original")} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Open</a>
            <a className={`${ui.button} ${ui.secondary}`} href={fileUrl(organisationId, item.id, "original", true)} download={item.name}><Download size={16} aria-hidden="true" /> Download</a>
          </>
        ) : null}
      </div>
    </div>
  );
}
