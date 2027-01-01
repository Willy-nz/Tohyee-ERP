"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Empty, Field, Notice, PageHeader, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import type { LibraryChange, LibraryItem, LibraryPage, LibraryShow } from "@/lib/marketing/library-rules";
import { LibraryDoubles } from "./library-doubles";
import { FolderField, itemLabel, NotLinked, saveLibrary, SortWithAiButton, Thumb } from "./library-shared";
import { LibraryViewer } from "./library-viewer";
import chips from "./ideas.module.css";
import styles from "./library.module.css";
import shared from "./marketing.module.css";

type Linked = Extract<LibraryPage, { linked: true }>;
const PAGE = 60;
/** The most one answer holds. */
const MOST = 600;
const START = { show: "all" as LibraryShow, folder: null as string | null, tag: "", kind: "", unused: false };

/** Marketing › Library: the photos and clips in BooBooHome's Work folder, and what's good for what (MKT46). */
export function Library({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState(START);
  const [limit, setLimit] = useState(PAGE);
  const [round, setRound] = useState(0);
  const [page, setPage] = useState<LibraryPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [doubles, setDoubles] = useState(false);
  const [chosen, setChosen] = useState<ReadonlyMap<string, LibraryItem> | null>(null);
  const { show, folder, tag, kind, unused } = filter;
  const asked = JSON.stringify({ organisationId, show, folder: folder || null, noFolder: folder === "" || null, tag: tag || null, kind: kind || null, unused: unused || null, q: q || null, limit });
  const latest = useRef("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(typed.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    // An answer to older filters is dropped.
    const mine = `${round} ${asked}`;
    latest.current = mine;
    api<LibraryPage>("/api/marketing/library", { query: JSON.parse(asked) }).then(
      (answer) => {
        if (latest.current !== mine) return;
        setPage(answer);
        setError(null);
      },
      (caught) => {
        if (latest.current === mine) setError(errorMessage(caught));
      },
    );
  }, [asked, round]);

  const change = (next: Partial<typeof START>) => {
    setFilter((now) => ({ ...now, ...next }));
    setLimit(PAGE);
  };
  const clear = () => {
    setTyped("");
    setQ("");
    change(START);
  };
  const again = () => setRound((value) => value + 1);
  const save = async (changes: LibraryChange[]) => {
    try {
      await saveLibrary(organisationId, changes);
    } finally {
      again();
    }
  };
  const toggle = (item: LibraryItem) =>
    setChosen((now) => {
      const next = new Map(now);
      if (!next.delete(item.id)) next.set(item.id, item);
      return next;
    });

  const linked = page?.linked ? page : null;
  const header = (
    <PageHeader
      title="Library"
      actions={edit && linked ? <><SortWithAiButton />{linked.counts.unsorted ? <Link className={`${ui.button} ${ui.primary}`} href="/marketing/library/sort">Sort {linked.counts.unsorted}</Link> : null}</> : null}
    />
  );
  if (!page) return <>{header}{error ? <><Notice tone="error">{error}</Notice><Button variant="secondary" onClick={again}>Try again</Button></> : <p role="status">Loading…</p>}</>;
  if (!linked) return <>{header}<NotLinked /></>;

  const { counts } = linked;
  const names = linked.folders.flatMap(({ name }) => name || []);
  const at = linked.items.findIndex((item) => item.id === open);
  const filtered = typed !== "" || JSON.stringify(filter) !== JSON.stringify(START);
  return (
    <>
      {header}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {linked.problem ? <Notice tone="warning">{linked.problem}</Notice> : null}
      {counts.doubles || doubles ? <div className={shared.inline}><Button variant="secondary" size="small" aria-pressed={doubles} onClick={() => { setDoubles(!doubles); setChosen(null); }}>{doubles ? "Back to the library" : `Likely doubles (${counts.doubles})`}</Button></div> : null}
      {doubles ? <LibraryDoubles organisationId={organisationId} onChanged={again} /> : (
        <>
          <div className={shared.toolbar}>
            <input type="search" aria-label="Search" placeholder="Search…" maxLength={200} value={typed} onChange={(event) => { setTyped(event.target.value); setLimit(PAGE); }} />
            <select aria-label="Show" value={show} onChange={(event) => change({ show: event.target.value as LibraryShow })}>
              <option value="all">Everything</option>
              <option value="unsorted">Not sorted yet ({counts.unsorted})</option>
              {counts.suggested || show === "suggested" ? <option value="suggested">AI has suggested ({counts.suggested})</option> : null}
              <option value="left_out">Left out ({counts.leftOut})</option>
              {counts.missing || show === "missing" ? <option value="missing">Missing ({counts.missing})</option> : null}
            </select>
            <select aria-label="Photo or video" value={kind} onChange={(event) => change({ kind: event.target.value })}>
              <option value="">Photos and videos</option>
              <option value="photo">Photos</option>
              <option value="video">Videos</option>
            </select>
            {linked.tags.length || tag ? (
              <select aria-label="Tag" value={tag} onChange={(event) => change({ tag: event.target.value })}>
                <option value="">All tags</option>
                {linked.tags.map((name) => <option key={name}>{name}</option>)}
              </select>
            ) : null}
            <label className={ui.checkbox}><input type="checkbox" checked={unused} onChange={(event) => change({ unused: event.target.checked })} /> Not used in a post</label>
            {edit && linked.items.length ? <Button variant="secondary" size="small" aria-pressed={chosen !== null} onClick={() => setChosen(chosen ? null : new Map())}>Select</Button> : null}
          </div>
          <div className={chips.chips} role="group" aria-label="Folder">
            <button type="button" className={chips.chip} aria-pressed={folder === null} onClick={() => change({ folder: null })}>All <span>{linked.folders.reduce((sum, { count }) => sum + count, 0)}</span></button>
            {linked.folders.map(({ name, count }) => <button key={name} type="button" className={chips.chip} aria-pressed={folder === name} onClick={() => change({ folder: folder === name ? null : name })}>{name || "No folder"} <span>{count}</span></button>)}
          </div>
          <p className={shared.said} role="status">{linked.total} found</p>
          {!linked.total && filtered ? <div className={shared.noResults}>Nothing matches. <Button variant="secondary" onClick={clear}>Clear filters</Button></div> : null}
          {!linked.total && !filtered ? <Empty picture="marketing">Nothing here yet. In BooBooHome, add photos or videos and choose Work.</Empty> : null}
          <Grid organisationId={organisationId} page={linked} chosen={chosen} onTap={(item) => (chosen ? toggle(item) : setOpen(item.id))} />
          {linked.nextCursor && limit < MOST ? <div className={ui.actions}><Button variant="secondary" onClick={() => setLimit(Math.min(MOST, limit + PAGE * 2))}>Show more</Button><span className={shared.quiet}>{linked.items.length} of {linked.total}</span></div> : null}
          {linked.nextCursor && limit >= MOST ? <p className={shared.quiet}>The newest {linked.items.length} of {linked.total}. Search or choose a folder to see others.</p> : null}
          {chosen ? <Together key="together" chosen={[...chosen.values()]} folders={names} onSave={save} onDone={() => setChosen(null)} /> : null}
          {at >= 0 ? <LibraryViewer organisationId={organisationId} items={linked.items} at={at} folders={names} onGo={setOpen} onSave={save} /> : null}
        </>
      )}
    </>
  );
}

function Grid({ organisationId, page, chosen, onTap }: { organisationId: string; page: Linked; chosen: ReadonlyMap<string, LibraryItem> | null; onTap: (item: LibraryItem) => void }) {
  return (
    <ul className={styles.grid}>
      {page.items.map((item) => (
        <li key={item.id}>
          <button type="button" className={styles.tile} aria-pressed={chosen ? chosen.has(item.id) : undefined} aria-label={itemLabel(item)} title={item.name} onClick={() => onTap(item)}>
            <Thumb organisationId={organisationId} item={item} />
            {chosen ? <span className={styles.tick} aria-hidden="true">{chosen.has(item.id) ? <Check size={16} /> : null}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Files, tags or leaves out several at once. */
function Together({ chosen, folders, onSave, onDone }: { chosen: LibraryItem[]; folders: string[]; onSave: (changes: LibraryChange[]) => Promise<void>; onDone: () => void }) {
  const [folder, setFolder] = useState("");
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(change: Omit<LibraryChange, "id">) {
    setBusy(true);
    setError(null);
    try {
      await onSave(chosen.map(({ id }) => ({ id, ...change })));
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  const allOut = chosen.length > 0 && chosen.every((item) => item.choice === "no");
  const nothing = busy || !chosen.length || chosen.length > 200;
  return (
    <div className={styles.together} role="group" aria-label="Selected">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={shared.between}><strong role="status">{chosen.length} selected{chosen.length > 200 ? ". Choose at most 200." : ""}</strong><Button variant="secondary" size="small" onClick={onDone}>Cancel</Button></div>
      <div className={styles.togetherFields}>
        <FolderField label="Folder" folders={folders} value={folder} none="Leave as it is" onChange={setFolder} />
        <Field label="Add tags"><input value={tags} placeholder="mug, glaze" onChange={(event) => setTags(event.target.value)} /></Field>
      </div>
      <div className={ui.actions}>
        <Button disabled={nothing || !(folder.trim() || tags.trim())} onClick={() => void save({ ...(folder.trim() ? { folder } : {}), ...(tags.trim() ? { addTags: tags.split(",") } : {}) })}>Save</Button>
        <Button variant="secondary" disabled={nothing} onClick={() => void save({ choice: allOut ? "keep" : "no" })}>{allOut ? "Put them back" : "Leave them out"}</Button>
      </div>
    </div>
  );
}
