"use client";

import { Check, Copy, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { MoreMenu } from "@/components/more-menu";
import { Badge, Button, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import { type Permission, PERMISSION_WORDS } from "@/lib/marketing/content-rules";
import { cannotUse, postFromIdea } from "@/lib/marketing/idea-rules";
import type { Idea } from "@/lib/marketing/ideas";
import type { Post } from "@/lib/marketing/posts";
import { copyText } from "./copy-text";
import { IdeaForm } from "./idea-form";
import { Stars } from "./reviews-parts";
import shared from "./marketing.module.css";
import styles from "./ideas.module.css";

const PERMISSION_TONES = { named: "green", unnamed: "blue", no: "red", unknown: "amber" } as const satisfies Record<Permission, string>;

/** One hook, quote or saved post, and a way to start a post from it (MKT25). */
export function IdeaCard({ organisationId, idea, onChanged, onOpenPost }: { organisationId: string; idea: Idea; onChanged: (idea: Idea | null) => void; onOpenPost: (postId: string) => void }) {
  const { can } = useWorkspace();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = can("bookkeeper");
  const refused = cannotUse(idea.kind, idea);

  async function run(work: () => Promise<void>) {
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
  async function use() {
    if (idea.kind === "words" && idea.permission === "unknown" && !(await confirm("They haven't been asked if this can be shared. Ask before you post it.", { title: "Not asked yet", confirmLabel: "Make the post" }))) return;
    await run(async () => {
      const { post } = await api<{ post: Post }>("/api/marketing/posts", { method: "POST", body: { organisationId, ideaId: idea.id, ...postFromIdea(idea.kind, idea) } });
      onOpenPost(post.id);
    });
  }
  const tick = () => run(async () => onChanged((await api<{ idea: Idea }>(`/api/marketing/ideas/${idea.id}`, { method: "PATCH", body: { organisationId, version: idea.version, usedBefore: !idea.usedBefore } })).idea));
  async function remove() {
    if (!(await confirm("Posts made from it stay.", { title: "Remove this?", confirmLabel: "Remove", danger: true }))) return;
    await run(async () => {
      await api(`/api/marketing/ideas/${idea.id}`, { method: "DELETE", query: { organisationId } });
      onChanged(null);
    });
  }

  if (editing) {
    return <div className={styles.card}><IdeaForm organisationId={organisationId} kind={idea.kind} idea={idea} onCancel={() => setEditing(false)} onSaved={(next) => { setEditing(false); onChanged(next); }} /></div>;
  }
  const from = [idea.saidBy, idea.source, idea.saidOn ? formatDate(idea.saidOn) : ""].filter(Boolean).join(", ");
  return (
    <article className={styles.card}>
      <div className={shared.between}>
        <span className={shared.quiet}>{[idea.category, idea.kind === "words" ? "" : idea.suits].filter(Boolean).join(" · ")}</span>
        <Used idea={idea} />
      </div>
      {idea.kind === "words" ? <blockquote className={styles.quote}>{idea.body}</blockquote> : <p className={idea.kind === "hook" ? styles.hook : styles.saved}>{idea.body}</p>}
      {idea.stars ? <Stars count={idea.stars} /> : null}
      {from ? <p className={shared.quiet}>{from}</p> : null}
      {idea.kind === "words" ? <div><Badge tone={PERMISSION_TONES[idea.permission]}>{PERMISSION_WORDS[idea.permission]}</Badge></div> : null}
      {idea.tags.length ? <p className={shared.quiet}>{idea.tags.join(", ")}</p> : null}
      <Part label="Why it works" words={idea.why} />
      <Part label="What to borrow" words={idea.borrow} />
      <Part label="Our version" words={idea.ours} />
      <More label={idea.kind === "save" ? "Their caption" : "Caption"} words={idea.caption} />
      <More label="Slides" words={idea.slides} />
      <More label="Notes" words={idea.note} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={`${ui.actions} ${styles.foot}`}>
        {change ? (
          refused ? (
            idea.kind === "save" ? <Button size="small" variant="secondary" onClick={() => setEditing(true)}>Write our version</Button> : null
          ) : (
            <Button size="small" disabled={busy} onClick={() => void use()}>{busy ? "Working…" : idea.used ? "Use again" : "Use this"}</Button>
          )
        ) : null}
        {idea.kind === "hook" ? <CopyButton label="Copy hook" words={idea.body} /> : null}
        {idea.kind === "hook" && idea.caption ? <CopyButton label="Copy caption" words={idea.caption} /> : null}
        {idea.link ? <a className={styles.out} href={idea.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" /> {idea.kind === "save" ? "See the post" : "Open link"}</a> : null}
        {change ? (
          <MoreMenu
            items={[
              { label: "Edit", onSelect: () => setEditing(true) },
              { label: idea.usedBefore ? "Take off the used tick" : "Mark as used", onSelect: () => void tick(), disabled: busy },
              { label: "Remove", onSelect: () => void remove(), danger: true, disabled: busy },
            ]}
          />
        ) : null}
      </div>
    </article>
  );
}

function Used({ idea }: { idea: Idea }) {
  if (!idea.usedIn) return idea.usedBefore ? <Badge>Used</Badge> : null;
  const { postId, title, status, on } = idea.usedIn;
  return <Link className={styles.used} href={`/marketing/posts/${postId}`} title={title}>{status === "posted" ? "Posted" : "Scheduled"}{on ? ` ${formatDate(on)}` : ""}</Link>;
}

const Part = ({ label, words }: { label: string; words: string }) =>
  words ? <div className={styles.part}><strong>{label}</strong><p className={shared.caption}>{words}</p></div> : null;
const More = ({ label, words }: { label: string; words: string }) =>
  words ? <details className={shared.gone}><summary>{label}</summary><p className={shared.caption}>{words}</p></details> : null;

function CopyButton({ label, words }: { label: string; words: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  async function copy() {
    try {
      await copyText(words);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return <Button size="small" variant="secondary" aria-live="polite" onClick={() => void copy()} onBlur={() => setCopied(null)}>{copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied === null ? label : copied ? "Copied" : "Couldn't copy"}</Button>;
}
