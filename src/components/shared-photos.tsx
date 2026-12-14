"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHydrated } from "@/components/hooks";
import { Button, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { addFileForAi } from "@/lib/client/ai-file-upload";
import { errorMessage } from "@/lib/client/api";
import { canReceiveShares, forgetShares, onShared, sendShared, takeShares, waitingShares, type WaitingShares } from "@/lib/native/share";
import styles from "./shared-photos.module.css";

/*
 * Pictures shared to the Android app from another app (AIW22-AIW24): the
 * gallery's Share › Tohyee. On whatever page is open, this offers to add
 * them to Files for the AI in the organisation that's open, with an
 * optional note, and says what happened. Nothing is attached to a job: the
 * person or their AI does that afterwards. Renders nothing in a browser and
 * in apps from before 0.76.
 */

const FILES_PATH = "/operations/ai/workspace#files";

function photos(count: number): string {
  return count === 1 ? "1 photo" : `${count} photos`;
}

export function SharedPhotos() {
  const hydrated = useHydrated();
  const { current, can } = useWorkspace();
  const [waiting, setWaiting] = useState<WaitingShares | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<{ count: number; organisation: string; unreadable: number } | null>(null);
  /** After a failure: the photos still to send, and how many went before it. */
  const [unsent, setUnsent] = useState<{ files: File[]; sent: number } | null>(null);
  const sending = useRef(false);
  /** Another share arrived while one was being sent: the app's copies are now the newer share's. */
  const arrived = useRef(false);

  const look = useCallback(async (fresh: boolean) => {
    if (sending.current) {
      arrived.current = arrived.current || fresh;
      return;
    }
    const found = await waitingShares();
    if (sending.current) return;
    if (found.count === 0 && found.skipped === 0) {
      if (fresh) setWaiting(null);
      return;
    }
    if (fresh) {
      // A new share replaces whatever this was showing.
      setUnsent(null);
      setError(null);
      setProgress(null);
      setSentTo(null);
    }
    setWaiting(found);
  }, []);

  useEffect(() => {
    if (!hydrated || !canReceiveShares()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- asked once when the page opens; the answer comes back later
    void look(false);
    const stop = onShared(() => void look(true));
    return stop;
  }, [hydrated, look]);

  if (!waiting && !sentTo) return null;

  const close = () => {
    void forgetShares();
    setUnsent(null);
    setWaiting(null);
    setSentTo(null);
    setError(null);
    setProgress(null);
    setNote("");
  };

  if (sentTo) {
    return (
      <aside className={styles.prompt} aria-label="Photos shared to Tohyee">
        <Notice tone="success">
          {photos(sentTo.count)} added to Files for the AI in {sentTo.organisation}. Ask your AI to look at {sentTo.count === 1 ? "it and put it where it belongs" : "them and put them where they belong"}.
        </Notice>
        {sentTo.unreadable > 0 ? <Notice tone="warning">{sentTo.unreadable === 1 ? "1 more couldn't" : `${sentTo.unreadable} more couldn't`} be read from the phone. Share {sentTo.unreadable === 1 ? "it" : "them"} again.</Notice> : null}
        <div className={styles.buttons}>
          <Link className={`${ui.button} ${ui.secondary}`} href={FILES_PATH} onClick={close}>
            Open Files for the AI
          </Link>
          <Button type="button" onClick={close}>
            Close
          </Button>
        </div>
      </aside>
    );
  }
  if (!waiting) return null;

  const send = async () => {
    if (!current || sending.current) return;
    const organisation = current;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      let files = unsent?.files ?? null;
      const before = unsent?.sent ?? 0;
      let unreadable = 0;
      if (!files) {
        const taken = await takeShares();
        files = taken.files;
        unreadable = taken.unreadable;
      }
      if (files.length === 0) {
        setError("The photos couldn't be read from the phone. Tap Not now, then share them again.");
        return;
      }
      const total = before + files.length;
      const result = await sendShared(files, async (file, index) => {
        if (total > 1) setProgress(`Sending ${before + index + 1} of ${total}…`);
        await addFileForAi(organisation.id, file, note.trim() || null);
      });
      if (result.left.length > 0) {
        setUnsent({ files: result.left, sent: before + result.sent });
        const went = before + result.sent;
        setError(`${errorMessage(result.error)} ${went === 0 ? "Nothing was added." : `${photos(went)} added; ${photos(result.left.length)} still to send.`}`);
        return;
      }
      setUnsent(null);
      if (!arrived.current) await forgetShares();
      setWaiting(null);
      setNote("");
      setSentTo({ count: total, organisation: organisation.displayName, unreadable });
      window.dispatchEvent(new Event("tohyee:ai-files-changed"));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      sending.current = false;
      setBusy(false);
      setProgress(null);
      if (arrived.current) {
        arrived.current = false;
        void look(true);
      }
    }
  };

  const allowed = Boolean(current) && can("bookkeeper");
  const count = unsent ? unsent.files.length : waiting.count;

  return (
    <aside className={styles.prompt} aria-label="Photos shared to Tohyee">
      {count > 0 ? (
        <p className={styles.words}>
          <strong>Add {photos(count)} to Files for the AI?</strong>
          {current ? <> They go to {current.displayName}.</> : null}
        </p>
      ) : (
        <p className={styles.words}>
          <strong>Nothing to add.</strong>
        </p>
      )}
      {waiting.skipped > 0 ? (
        <Notice tone="warning">
          {waiting.skipped === 1 ? "1 item was" : `${waiting.skipped} items were`} left out. Tohyee takes up to 20 pictures at a time, each 25 MB or less.
        </Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {count > 0 && !current ? <Notice tone="warning">Choose an organisation first.</Notice> : null}
      {count > 0 && current && !allowed ? <Notice tone="warning">Only bookkeepers and above can add files for the AI in {current.displayName}. Open another organisation, or tap Not now.</Notice> : null}
      {count > 0 && allowed ? (
        <>
          <Field label="What they are" hint="Optional: an order number or a name, to help the AI">
            <input value={note} maxLength={1000} disabled={busy} onChange={(event) => setNote(event.target.value)} />
          </Field>
          <p className={styles.detail}>{progress ?? "Nothing is attached to a job yet. You or your AI choose where each photo belongs."}</p>
        </>
      ) : null}
      <div className={styles.buttons}>
        {count > 0 && allowed ? (
          <Button type="button" disabled={busy} onClick={() => void send()}>
            {busy ? "Sending…" : unsent ? "Try again" : "Add them"}
          </Button>
        ) : null}
        <Button type="button" variant="secondary" disabled={busy} onClick={close}>
          Not now
        </Button>
      </div>
    </aside>
  );
}
