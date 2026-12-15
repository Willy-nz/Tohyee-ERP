"use client";

import { useEffect, useRef, useState } from "react";
import { AndroidPhotoHelp, PhonePhotoSetup } from "@/components/phone-photo-setup";
import { useApiData } from "@/components/hooks";
import { Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { useConfirm } from "@/components/confirm-dialog";
import type { AiFile } from "@/lib/ai-workspace/files";
import { addFileForAi } from "@/lib/client/ai-file-upload";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime } from "@/lib/format";
import styles from "./ai-files.module.css";

const picture = (file: AiFile) => ["image/jpeg", "image/png"].includes(file.contentType);

export function AiFiles({ organisationId, workshop = false }: { organisationId: string; workshop?: boolean }) {
  const { can } = useWorkspace();
  const canAdd = can("bookkeeper");
  const confirm = useConfirm();
  const files = useApiData<{ files: AiFile[] }>("/api/ai-workspace/files", { organisationId });
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [photosOnly, setPhotosOnly] = useState(workshop);
  const [limit, setLimit] = useState(24);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const reload = files.reload;
  useEffect(() => {
    window.addEventListener("tohyee:ai-files-changed", reload);
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener("tohyee:ai-files-changed", reload);
      window.removeEventListener("focus", reload);
    };
  }, [reload]);

  async function upload(input: HTMLInputElement) {
    const selected = Array.from(input.files ?? []);
    input.value = "";
    if (busy || !selected.length) return;
    setBusy(true);
    setError("");
    const failures: string[] = [];
    let added = 0;
    try {
      for (const [i, file] of selected.entries()) {
        setMessage(`Adding ${i + 1} of ${selected.length}…`);
        try {
          await addFileForAi(organisationId, file, note.trim() || null);
          added++;
        } catch (err) {
          failures.push(file.name + " — " + errorMessage(err));
        }
      }
      setError(failures.join(" "));
      setMessage(added ? `Added ${added} of ${selected.length} to Files for the AI.` : "");
      if (added) {
        setQuery("");
        setLimit(24);
        setPhotosOnly(workshop && selected.every((file) => file.type.startsWith("image/") || /\.(jpe?g|png|heic|heif)$/i.test(file.name)));
        if (!failures.length) setNote("");
        reload();
      }
    } finally {
      setBusy(false);
    }
  }

  async function archive(file: AiFile) {
    if (!(await confirm(`Archive ${file.fileName} from this organisation’s AI files? It will disappear from both Workshop and AI.`))) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api(`/api/ai-workspace/files/${file.id}?organisationId=${encodeURIComponent(organisationId)}`, { method: "DELETE" });
      reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const term = query.trim().toLowerCase();
  const visible = (files.data?.files ?? []).filter((file) =>
    (!photosOnly || picture(file)) && [file.fileName, file.note, "#" + file.id, file.uploadedByEmail].join(" ").toLowerCase().includes(term)
  );
  return (
    <div className={ui.stack}>
      <Card title="Files for the AI" description={workshop
        ? "Photos go to this organisation’s AI inbox. Ask your AI to attach them to a job."
        : "Add photos, spreadsheets or notes for your connected AI. These files are shared across this organisation."}>
        {canAdd ? (
          <>
            <Field label={workshop ? "Order or customer (optional)" : "Note (optional)"}>
              <input disabled={busy} value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} placeholder={workshop ? "e.g. #1100 · wax impression" : "What should your AI know?"} />
            </Field>
            <div className={styles.actions}>
              <input ref={camera} type="file" hidden accept="image/*" capture="environment" onChange={(e) => void upload(e.currentTarget)} />
              <input ref={picker} type="file" hidden multiple accept=".csv,.tsv,.txt,.json,.md,.xml,.tab,.xlsx,.jpg,.jpeg,.png,.heic,.heif" onChange={(e) => void upload(e.currentTarget)} />
              <Button disabled={busy} onClick={() => camera.current?.click()}>Take photo</Button>
              <Button variant="secondary" disabled={busy} onClick={() => picker.current?.click()}>Choose files</Button>
            </div>
            <p className={ui.muted}>JPG, PNG, text, CSV or Excel. Up to 10 MB each. AI can preview photos up to 5 MB.</p>
            <div className={styles.phone}>
              <PhonePhotoSetup key={organisationId} organisationId={organisationId} />
              <AndroidPhotoHelp />
            </div>
          </>
        ) : <p className={ui.muted}>Bookkeeper access is required to add or preview photos and set up phone sharing.</p>}
        {message ? <div role="status"><Notice tone={busy ? "info" : "success"}>{message}</Notice></div> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </Card>
      <div className={styles.search}>
        <input type="search" aria-label="Find AI files" value={query} placeholder="Search files or notes" onChange={(e) => { setQuery(e.target.value); setLimit(24); }} />
        <select aria-label="File type" value={photosOnly ? "photos" : "all"} onChange={(e) => { setPhotosOnly(e.target.value === "photos"); setLimit(24); }}>
          <option value="photos">Photos</option><option value="all">All files</option>
        </select>
        <Button variant="secondary" disabled={busy} onClick={reload}>Refresh</Button>
      </div>
      {files.error || files.refreshError ? <Notice tone="error">{files.error ?? files.refreshError}</Notice> : null}
      {files.loading ? <p role="status">Loading files…</p> : null}
      {files.data && visible.length === 0 ? <Empty>{term ? "No matches." : photosOnly ? "No photos yet. Choose All files to see other uploads." : "No files yet."}</Empty> : null}
      <ul className={photosOnly ? styles.gallery : styles.list}>
        {visible.slice(0, limit).map((file) => {
          const label = file.fileName.startsWith("phone-") ? "Photo #" + file.id : file.fileName;
          const url = `/api/ai-workspace/files/${file.id}?organisationId=${encodeURIComponent(organisationId)}`;
          return (
            <li key={file.id}>
              {canAdd && picture(file) ? (
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {/* Authenticated image requests need the signed-in browser session. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} loading="lazy" alt="" onError={(event) => { event.currentTarget.hidden = true; }} />
                  <strong>{file.note || label}</strong>
                </a>
              ) : <strong>{file.note || label}</strong>}
              <div className={styles.meta}>
                {file.note ? <span>{label}</span> : null}
                <span>{formatDateTime(file.uploadedAt)} · {Math.max(1, Math.round(file.sizeBytes / 1024))} KB</span>
                <span>{file.uploadedByEmail}</span>
              </div>
              {canAdd ? <button className={styles.archive} type="button" disabled={busy} onClick={() => void archive(file)}>Archive</button> : null}
            </li>
          );
        })}
      </ul>
      {visible.length > limit ? <Button variant="secondary" onClick={() => setLimit(limit + 24)}>Show more ({visible.length - limit})</Button> : null}
    </div>
  );
}
