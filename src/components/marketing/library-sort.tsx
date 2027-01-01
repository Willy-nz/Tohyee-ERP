"use client";

import { ArrowLeft, ArrowRight, Check, Plus, Undo2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { Button, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { agreeWith, FOLDER_LIMIT, type LibraryChange, type LibraryChoice, type LibraryItem, type LibraryPage, SORT_BATCH } from "@/lib/marketing/library-rules";
import { fileUrl, itemLabel, NotLinked, saveLibrary, Thumb } from "./library-shared";
import { SortPicture, SwipeCard } from "./library-swipe";
import chips from "./ideas.module.css";
import styles from "./library.module.css";
import shared from "./marketing.module.css";

type Batch = { items: LibraryItem[]; nextCursor: string | null; folders: string[]; left: number };

const getBatch = async (organisationId: string, cursor: string | null): Promise<Batch | null> => {
  const page = await api<LibraryPage>("/api/marketing/library", { query: { organisationId, show: "unsorted", limit: SORT_BATCH, cursor } });
  return page.linked ? { items: page.items, nextCursor: page.nextCursor, folders: page.folders.flatMap(({ name }) => name || []), left: page.counts.unsorted } : null;
};

/** Sorting, one at a time and full screen, in short goes (MKT47). */
export function LibrarySort({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [batch, setBatch] = useState<Batch | null | "loading">("loading");
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState(true);
  /** Each go, newest last: one, or a screenful agreed to together. */
  const [steps, setSteps] = useState<Array<{ ids: string[]; skipped: boolean }>>([]);
  /** Skipped in the goes before this one. */
  const [behind, setBehind] = useState(0);
  const [together, setTogether] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const versions = useRef(new Map<string, number>());
  /** Saves go one after another, so an undo never overtakes what it undoes. */
  const saving = useRef<Promise<unknown>>(Promise.resolve());

  const show = (next: Batch | null) => {
    versions.current = new Map(next?.items.map((item) => [item.id, item.version]));
    setBatch(next);
    setSteps([]);
    setTogether(false);
  };
  const fetchBatch = (cursor: string | null) =>
    saving.current.then(() => getBatch(organisationId, cursor)).then(show, (caught) => {
      setBatch({ items: [], nextCursor: null, folders: [], left: 0 });
      setError(errorMessage(caught));
    });
  const first = useEffectEvent(() => void fetchBatch(null));
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    first();
  }, []);
  const load = (cursor: string | null) => {
    setBehind(cursor ? behind + skipped : 0);
    setError(null);
    setBatch("loading");
    void fetchBatch(cursor);
  };

  const items = batch && batch !== "loading" ? batch.items : [];
  const gone = new Set(steps.flatMap((step) => step.ids));
  const waiting = items.filter((item) => !gone.has(item.id));
  const item = waiting[0] as LibraryItem | undefined;
  const skipped = steps.filter((step) => step.skipped).length;

  /** Saves behind the scenes; the next one shows straight away. If it couldn't be saved, it comes back. */
  function save(ids: string[], changes: () => LibraryChange[]) {
    setError(null);
    saving.current = saving.current.then(async () => {
      try {
        for (const { id, version } of await saveLibrary(organisationId, changes())) versions.current.set(id, version);
      } catch (caught) {
        setError(errorMessage(caught));
        setSteps((now) => now.filter((step) => !step.ids.some((id) => ids.includes(id))));
      }
    });
  }
  function decide(which: LibraryItem, choice: LibraryChoice, folder: string | null) {
    if (!edit) return;
    setFresh(false);
    setAdding(null);
    setSteps((now) => [...now, { ids: [which.id], skipped: false }]);
    save([which.id], () => [{ id: which.id, version: versions.current.get(which.id), choice, folder }]);
  }
  const choose = (choice: LibraryChoice) => {
    if (item) decide(item, choice, choice === "keep" ? (item.suggestedFolder ?? item.folder) : item.folder);
  };
  const skip = () => {
    if (item) setSteps((now) => [...now, { ids: [item.id], skipped: true }]);
  };
  function agreeAll(which: LibraryItem[]) {
    setTogether(false);
    setFresh(false);
    const ids = which.map(({ id }) => id);
    setSteps((now) => [...now, { ids, skipped: false }]);
    save(ids, () => which.flatMap((one) => ({ id: one.id, version: versions.current.get(one.id), ...agreeWith(one)! })));
  }
  function undo() {
    const last = steps.at(-1);
    if (!last) return;
    setSteps(steps.slice(0, -1));
    const before = items.filter(({ id }) => last.ids.includes(id));
    if (!last.skipped) save([], () => before.map(({ id, choice, folder }) => ({ id, version: versions.current.get(id), choice, folder })));
  }
  const leave = async () => {
    await saving.current;
    router.push("/marketing/library");
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || together || (event.target as Element | null)?.closest?.("input, textarea, select")) return;
    const does = { ArrowRight: () => choose("keep"), ArrowLeft: () => choose("no"), ArrowDown: skip, u: undo }[event.key];
    if (!does || !edit) return;
    event.preventDefault();
    does();
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  const suggested = waiting.filter((one) => agreeWith(one));
  const agree = item ? agreeWith(item) : null;
  const sameAs = item?.sameAs ? items.find((one) => one.id === item.sameAs) : undefined;
  const next = waiting[1];
  return (
    <dialog
      ref={dialog}
      className={styles.sorter}
      aria-label="Sort photos and clips"
      // A second Escape closes it whatever is said below.
      onClose={() => void leave()}
      onCancel={(event) => {
        event.preventDefault();
        if (adding !== null) setAdding(null);
        else if (together) setTogether(false);
        else void leave();
      }}
    >
      <div className={shared.between}>
        <Button variant="secondary" size="small" aria-label="Stop sorting" onClick={() => void leave()}><X size={18} aria-hidden="true" /></Button>
        <span role="status">{item ? `${items.length - waiting.length + 1} of ${items.length}` : ""}</span>
        <Button variant="secondary" size="small" disabled={!steps.length} onClick={undo}><Undo2 size={16} aria-hidden="true" /> Undo</Button>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {batch === "loading" ? <p role="status">Loading…</p> : null}
      {batch === null ? <NotLinked /> : null}
      {!edit && item ? <Notice>Sorting is for bookkeepers and up.</Notice> : null}
      {together ? <Agree organisationId={organisationId} items={suggested} onAgree={agreeAll} onBack={() => setTogether(false)} /> : null}
      {item && edit && !together ? (
        <>
          {fresh && !steps.length ? <p className={styles.once}>Leaving out only hides it here. The files stay in BooBooHome.</p> : null}
          {suggested.length > 1 ? <div className={styles.centre}><Button variant="secondary" size="small" onClick={() => setTogether(true)}>See {suggested.length} suggestions together</Button></div> : null}
          <SwipeCard key={item.id} onChoose={choose}><SortPicture organisationId={organisationId} item={item} /></SwipeCard>
          {/* eslint-disable-next-line @next/next/no-img-element -- fetched early, so the next one is there when it's wanted */}
          {next?.hasPicture ? <img hidden src={fileUrl(organisationId, next.id, "large")} alt="" /> : null}
          <div className={styles.saysWhat}>
            <p>{item.about || item.name}</p>
            {agree ? <p className={shared.quiet}>AI: {agree.choice === "no" ? "leave out" : "keep"}{item.suggestedWhy ? `. ${item.suggestedWhy}` : ""}{sameAs ? ` (like ${sameAs.name})` : item.sameAs ? " (like another one)" : ""}</p> : null}
          </div>
          <div className={styles.choices}>
            <Button variant={agree?.choice === "no" ? "primary" : "secondary"} onClick={() => choose("no")}><ArrowLeft size={18} aria-hidden="true" /> Leave out</Button>
            <Button variant="secondary" size="small" onClick={skip}>Skip</Button>
            <Button variant={agree?.choice === "keep" ? "primary" : "secondary"} onClick={() => choose("keep")}>{item.suggestedFolder ? `Keep in ${item.suggestedFolder}` : "Keep"} <ArrowRight size={18} aria-hidden="true" /></Button>
          </div>
          <div className={`${chips.chips} ${styles.folders}`} role="group" aria-label="Keep in a folder">
            {batch !== "loading" && batch ? batch.folders.map((name) => <button key={name} type="button" className={`${chips.chip} ${name === item.suggestedFolder ? styles.suggested : ""}`} onClick={() => decide(item, "keep", name)}>{name}</button>) : null}
            {adding === null ? <button type="button" className={chips.chip} onClick={() => setAdding("")}><Plus size={14} aria-hidden="true" /> New</button> : null}
          </div>
          {adding !== null ? (
            <form
              className={shared.inline}
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                const name = adding.trim();
                if (!name) return;
                setBatch((now) => (now && now !== "loading" && !now.folders.some((folder) => folder.toLowerCase() === name.toLowerCase()) ? { ...now, folders: [...now.folders, name] } : now));
                decide(item, "keep", name);
              }}
            >
              <input autoFocus aria-label="New folder" maxLength={FOLDER_LIMIT} value={adding} onChange={(event) => setAdding(event.target.value)} />
              <Button type="submit" size="small" disabled={!adding.trim()}>Keep in it</Button>
            </form>
          ) : null}
        </>
      ) : null}
      {batch && batch !== "loading" && !item ? (
        <Done
          more={batch.nextCursor ? Math.min(SORT_BATCH, Math.max(1, batch.left - items.length - behind)) : behind + skipped}
          again={!batch.nextCursor && behind + skipped > 0}
          failed={!items.length && error !== null}
          done={gone.size - skipped}
          onMore={() => load(batch.nextCursor)}
          onStop={() => void leave()}
        />
      ) : null}
    </dialog>
  );
}

function Done({ more, again, failed, done, onMore, onStop }: { more: number; again: boolean; failed: boolean; done: number; onMore: () => void; onStop: () => void }) {
  return (
    <div className={styles.done}>
      {!failed ? <h2>{done ? `${done} done` : more ? "Nothing sorted this time" : "All sorted"}</h2> : null}
      <div className={ui.actions}>
        {failed ? <Button onClick={onMore}>Try again</Button> : more ? <Button onClick={onMore}>{again ? `Look at the ${more} skipped` : `${more} more?`}</Button> : null}
        <Button variant={failed || more ? "secondary" : "primary"} onClick={onStop}>Back to the library</Button>
      </div>
    </div>
  );
}

/** A screenful of the AI's suggestions, to agree with in one tap. Tap one to leave it for later. */
function Agree({ organisationId, items, onAgree, onBack }: { organisationId: string; items: LibraryItem[]; onAgree: (items: LibraryItem[]) => void; onBack: () => void }) {
  const [not, setNot] = useState<ReadonlySet<string>>(new Set());
  const agreed = items.filter((item) => !not.has(item.id));
  const toggle = (id: string) =>
    setNot((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <>
      <ul className={`${styles.grid} ${styles.agree}`}>
        {items.map((item) => {
          const agree = agreeWith(item)!;
          const words = agree.choice === "no" ? "Leave out" : (agree.folder ?? "Keep");
          return (
            <li key={item.id}>
              <button type="button" className={styles.tile} aria-pressed={!not.has(item.id)} aria-label={`${itemLabel(item)}. ${words}. ${item.suggestedWhy}`} onClick={() => toggle(item.id)}>
                <Thumb organisationId={organisationId} item={item} />
                <span className={styles.tick} aria-hidden="true">{not.has(item.id) ? null : <Check size={16} />}</span>
              </button>
              <strong>{words}</strong>
              {item.suggestedWhy ? <span className={shared.quiet}>{item.suggestedWhy}</span> : null}
            </li>
          );
        })}
      </ul>
      <div className={styles.choices}>
        <Button variant="secondary" onClick={onBack}>One at a time</Button>
        <Button disabled={!agreed.length} onClick={() => onAgree(agreed)}>Agree with {agreed.length}</Button>
      </div>
    </>
  );
}
