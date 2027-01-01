"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Empty, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import { type Permission, PERMISSION_WORDS } from "@/lib/marketing/content-rules";
import type { Post } from "@/lib/marketing/posts";
import type { FinishedPiece, ReadyReview, ReadyToShare as Ready } from "@/lib/marketing/ready-to-share";
import { Stars } from "./reviews-parts";
import shared from "./marketing.module.css";
import styles from "./reviews.module.css";

const ANSWERS: Array<[Permission, string]> = [["named", "Yes, with name"], ["unnamed", "Yes, no name"], ["no", "No"]];

/** Reviews and finished pieces nobody has posted yet (MKT44). `most`: how many of each to show, for a card on another page. */
export function ReadyToShare({ organisationId, most }: { organisationId: string; most?: number }) {
  const router = useRouter();
  const confirm = useConfirm();
  const loaded = useApiData<{ ready: Ready }>("/api/marketing/ready-to-share", { organisationId });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = loaded.data?.ready;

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
  async function use(what: { ideaId?: string; jobId?: string }, toAsk: string | null) {
    if (toAsk && !(await confirm(toAsk, { title: "Ask first", confirmLabel: "Make the post" }))) return;
    await run(async () => {
      const { post } = await api<{ post: Post }>("/api/marketing/ready-to-share", { method: "POST", body: { organisationId, ...what } });
      router.push(`/marketing/posts/${post.id}`);
    });
  }
  const answer = (review: ReadyReview, permission: Permission) =>
    run(async () => {
      await api(`/api/marketing/ideas/${review.id}`, { method: "PATCH", body: { organisationId, version: review.version, permission } });
      loaded.reload();
    });

  const some = <T,>(list: T[]) => (most ? list.slice(0, most) : list);
  const title = "Ready to share";
  const href = most ? "/marketing/ideas?show=ready" : undefined;
  if (!ready) return <Card title={title} href={href}>{loaded.error ? <Notice tone="error">{loaded.error}</Notice> : <p role="status">Loading…</p>}</Card>;
  const groups: Array<[string, ReadyReview[]]> = [["This week's reviews", some(ready.thisWeek)], ["Strong, not posted yet", some(ready.strong)]];
  const nothing = !ready.thisWeek.length && !ready.strong.length && !ready.pieces.length;
  return (
    <Card title={title} href={href}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {nothing ? <Empty picture="marketing">Nothing waiting.</Empty> : null}
      {groups.map(([name, reviews]) =>
        reviews.length ? (
          <section key={name} aria-label={name}>
            <h3 className={shared.small}>{name}</h3>
            <ul className={styles.list}>
              {reviews.map((review) => <li key={review.id}><Review organisationId={organisationId} review={review} busy={busy} onUse={() => void use({ ideaId: review.id, jobId: review.piece?.jobId }, review.permission === "unknown" ? "They haven't been asked if this can be shared. Ask before you post it." : review.piece ? "Their words are fine to share. Ask about the photos before you post them." : null)} onAnswer={(permission) => void answer(review, permission)} /></li>)}
            </ul>
          </section>
        ) : null,
      )}
      {ready.pieces.length ? (
        <section aria-label="Finished pieces not posted yet">
          <h3 className={shared.small}>Finished pieces not posted yet</h3>
          <ul className={styles.pieces}>{some(ready.pieces).map((piece) => <li key={piece.jobId}><Piece organisationId={organisationId} piece={piece} busy={busy} onUse={() => void use({ jobId: piece.jobId }, "Ask the customer before you post photos of their piece.")} /></li>)}</ul>
        </section>
      ) : null}
    </Card>
  );
}

function Review({ organisationId, review, busy, onUse, onAnswer }: { organisationId: string; review: ReadyReview; busy: boolean; onUse: () => void; onAnswer: (permission: Permission) => void }) {
  const change = useWorkspace().can("bookkeeper");
  const { quote, why } = review.strength;
  return (
    <article className={styles.review}>
      <div className={styles.line}>
        <Stars count={review.stars} />
        <span className={shared.quiet}>{[review.saidBy, review.product, review.saidOn ? formatDate(review.saidOn) : ""].filter(Boolean).join(" · ")}</span>
      </div>
      <blockquote className={styles.quote}>{quote}</blockquote>
      {why.length ? <p className={shared.quiet}>{why.join(" · ")}</p> : null}
      {quote !== review.body ? <details className={styles.all}><summary>All of it</summary><p>{review.body}</p></details> : null}
      {review.piece ? <><Photos organisationId={organisationId} piece={review.piece} /><PieceLine piece={review.piece} /></> : null}
      {review.permission === "unknown" && change ? (
        <fieldset className={styles.ask} disabled={busy}>
          <legend>Asked? They said</legend>
          {ANSWERS.map(([permission, words]) => <Button key={permission} size="small" variant="secondary" onClick={() => onAnswer(permission)}>{words}</Button>)}
        </fieldset>
      ) : null}
      <div className={styles.line}>
        {change ? <Button size="small" disabled={busy} onClick={onUse}>Use this</Button> : null}
        <Badge tone={review.permission === "named" ? "green" : review.permission === "unnamed" ? "blue" : "amber"}>{PERMISSION_WORDS[review.permission]}</Badge>
      </div>
    </article>
  );
}

function Photos({ organisationId, piece }: { organisationId: string; piece: FinishedPiece }) {
  const address = (id: string) => `/api/records/workshop-job/${piece.jobId}/attachments/${id}?organisationId=${encodeURIComponent(organisationId)}`;
  return (
    <div className={styles.photos}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private picture from this server */}
      {piece.photoIds.map((id, at) => <a key={id} href={address(id)} target="_blank" rel="noopener noreferrer"><img src={address(id)} alt={`${piece.description}, photo ${at + 1}`} loading="lazy" /></a>)}
    </div>
  );
}

const PieceLine = ({ piece }: { piece: FinishedPiece }) => (
  <p className={styles.line}>
    <Link href={`/operations/workshop/jobs?job=${piece.jobId}`}>{[piece.orderName, piece.customer].filter(Boolean).join(", ") || "Workshop"}</Link>
    <Badge tone="amber">Photos: ask first</Badge>
  </p>
);

function Piece({ organisationId, piece, busy, onUse }: { organisationId: string; piece: FinishedPiece; busy: boolean; onUse: () => void }) {
  const change = useWorkspace().can("bookkeeper");
  return (
    <article className={styles.review}>
      <Photos organisationId={organisationId} piece={piece} />
      <p><strong>{piece.description}</strong></p>
      <p className={shared.quiet}>Sent {formatDate(piece.sentOn)}</p>
      <PieceLine piece={piece} />
      {change ? <div><Button size="small" variant="secondary" disabled={busy} onClick={onUse}>Use this</Button></div> : null}
    </article>
  );
}
