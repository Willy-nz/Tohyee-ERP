"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Empty, Notice, PageHeader, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { IDEA_KINDS, type IdeaKind } from "@/lib/marketing/content-rules";
import type { Idea, IdeaPage } from "@/lib/marketing/ideas";
import { IdeaCard } from "./idea-card";
import { IdeaForm } from "./idea-form";
import { IdeaImport } from "./idea-import";
import { ReviewsCheck } from "./reviews-check";
import { ReadyToShare } from "./reviews-ready";
import shared from "./marketing.module.css";
import styles from "./ideas.module.css";

const TABS: Record<IdeaKind, string> = { hook: "Hooks", words: "Customer words", save: "Saves" };
const ADD: Record<IdeaKind, string> = { hook: "Add a hook", words: "Add their words", save: "Add a save" };
const NONE: Record<IdeaKind, string> = { hook: "No hooks yet.", words: "No customer words yet.", save: "No saved posts yet." };
/** In the address, so a tab can be bookmarked and Back works. */
const ADDRESS: Record<IdeaKind, string> = { hook: "hooks", words: "words", save: "saves" };

/** Marketing › Ideas: what posts are started from (MKT25). */
export function Ideas({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const router = useRouter();
  const show = useSearchParams().get("show");
  const ready = show === "ready";
  const kind = IDEA_KINDS.find((each) => ADDRESS[each] === show) ?? "hook";
  const [open, setOpen] = useState<{ what: "add" | "import"; kind: IdeaKind } | null>(null);
  const [round, setRound] = useState(0);
  const here = !ready && open?.kind === kind ? open.what : null;
  const again = () => setRound((value) => value + 1);
  return (
    <>
      <PageHeader
        title="Ideas"
        actions={can("bookkeeper") && !here && !ready ? <><Button variant="secondary" onClick={() => setOpen({ what: "import", kind })}>Bring in a list</Button><Button onClick={() => setOpen({ what: "add", kind })}>{ADD[kind]}</Button></> : null}
      />
      <nav className={ui.tabs} aria-label="Kinds of idea">
        {IDEA_KINDS.map((each) => (
          <Link key={each} href={`/marketing/ideas?show=${ADDRESS[each]}`} className={`${ui.tab} ${each === kind && !ready ? ui.tabActive : ""}`} aria-current={each === kind && !ready ? "page" : undefined}>{TABS[each]}</Link>
        ))}
        <Link href="/marketing/ideas?show=ready" className={`${ui.tab} ${ready ? ui.tabActive : ""}`} aria-current={ready ? "page" : undefined}>Ready to share</Link>
      </nav>
      {here === "add" ? <Card title={ADD[kind]}><IdeaForm key={kind} organisationId={organisationId} kind={kind} idea={null} onCancel={() => setOpen(null)} onSaved={() => { setOpen(null); again(); }} /></Card> : null}
      {here === "import" ? <Card title={`Bring in ${TABS[kind].toLowerCase()}`}><IdeaImport key={kind} organisationId={organisationId} kind={kind} onAdded={again} onClose={() => setOpen(null)} /></Card> : null}
      {kind === "words" && !ready ? <ReviewsCheck organisationId={organisationId} onAdded={again} /> : null}
      {ready ? <ReadyToShare organisationId={organisationId} /> : <IdeaList key={`${kind}-${round}`} organisationId={organisationId} kind={kind} onOpenPost={(postId) => router.push(`/marketing/posts/${postId}`)} />}
    </>
  );
}

function IdeaList({ organisationId, kind, onOpenPost }: { organisationId: string; kind: IdeaKind; onOpenPost: (postId: string) => void }) {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [tag, setTag] = useState("");
  const [unused, setUnused] = useState(false);
  const [page, setPage] = useState<IdeaPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const query = { organisationId, kind, q: q || null, category, noCategory: category === "" || null, tag: tag || null, unused: unused || null };
  const asked = JSON.stringify(query);
  /** The filters on screen now: an answer to older ones is dropped. */
  const latest = useRef(asked);

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(typed.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    latest.current = asked;
    api<IdeaPage>("/api/marketing/ideas", { query: JSON.parse(asked) }).then(
      (answer) => {
        if (latest.current !== asked) return;
        setPage(answer);
        setError(null);
      },
      (caught) => {
        if (latest.current === asked) setError(errorMessage(caught));
      },
    );
  }, [asked]);

  async function more() {
    setBusy(true);
    try {
      const answer = await api<IdeaPage>("/api/marketing/ideas", { query: { ...query, cursor: page?.nextCursor } });
      if (latest.current === asked) setPage((now) => (now ? { ...answer, ideas: [...now.ideas, ...answer.ideas] } : answer));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  /** Changes a card where it is, then counts again. */
  function changed(id: string, next: Idea | null) {
    setPage((now) => (now ? { ...now, ideas: next ? now.ideas.map((idea) => (idea.id === id ? next : idea)) : now.ideas.filter((idea) => idea.id !== id) } : now));
    api<IdeaPage>("/api/marketing/ideas", { query }).then(
      ({ total, categories, tags }) => {
        if (latest.current === asked) setPage((now) => (now ? { ...now, total, categories, tags } : now));
      },
      () => undefined,
    );
  }

  const filtered = Boolean(typed || category !== null || tag || unused);
  if (!page) return error ? <Notice tone="error">{error}</Notice> : <p role="status">Loading…</p>;
  if (!page.total && !filtered) return <Empty picture="marketing">{NONE[kind]}</Empty>;
  return (
    <>
      <div className={shared.toolbar}>
        <input type="search" aria-label="Search" placeholder="Search…" maxLength={200} value={typed} onChange={(event) => setTyped(event.target.value)} />
        {page.tags.length || tag ? (
          <select aria-label="Tag" value={tag} onChange={(event) => setTag(event.target.value)}>
            <option value="">All tags</option>
            {page.tags.map((name) => <option key={name}>{name}</option>)}
          </select>
        ) : null}
        <label className={ui.checkbox}><input type="checkbox" checked={unused} onChange={(event) => setUnused(event.target.checked)} /> Hide used</label>
      </div>
      {page.categories.length > 1 || category !== null ? (
        <div className={styles.chips} role="group" aria-label="Category">
          <button type="button" className={styles.chip} aria-pressed={category === null} onClick={() => setCategory(null)}>All <span>{page.categories.reduce((sum, { count }) => sum + count, 0)}</span></button>
          {page.categories.map(({ name, count }) => (
            <button key={name} type="button" className={styles.chip} aria-pressed={category === name} onClick={() => setCategory(category === name ? null : name)}>{name || "No category"} <span>{count}</span></button>
          ))}
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={shared.said} role="status">{page.total} found</p>
      {!page.total ? <div className={shared.noResults}>Nothing matches. <Button variant="secondary" onClick={() => { setTyped(""); setQ(""); setCategory(null); setTag(""); setUnused(false); }}>Clear filters</Button></div> : null}
      <ul className={styles.cards}>
        {page.ideas.map((idea) => <li key={idea.id}><IdeaCard organisationId={organisationId} idea={idea} onChanged={(next) => changed(idea.id, next)} onOpenPost={onOpenPost} /></li>)}
      </ul>
      {page.nextCursor ? <div className={ui.actions}><Button variant="secondary" disabled={busy} onClick={() => void more()}>{busy ? "Loading…" : "Show more"}</Button><span className={shared.quiet}>{page.ideas.length} of {page.total}</span></div> : null}
    </>
  );
}
