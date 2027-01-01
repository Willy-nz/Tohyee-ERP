"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type DragEvent, useEffect, useRef, useState } from "react";
import { Button, Notice } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, todayInBrowser } from "@/lib/format";
import { POST_STATUS_WORDS, POST_STATUSES, type PostStatus } from "@/lib/marketing/content-rules";
import { boardColumns, dayWith, shotLines } from "@/lib/marketing/plan";
import type { Post } from "@/lib/marketing/posts";
import { PurposeMarks } from "./purpose";
import { KindBadge } from "./shared";
import own from "./content.module.css";
import styles from "./marketing.module.css";
import plan from "./plan.module.css";

/** How many cards a column shows at first. */
const SOME = 20;

/** Posts by how far along they are (MKT39): drag one, or use its arrows. The server holds a move to the same rules as the post's page. */
export function PostBoard({ organisationId, posts, edit, onMoved }: { organisationId: string; posts: Post[]; edit: boolean; onMoved: () => void }) {
  // The one just moved, shown where it was put until the list has it.
  const [moved, setMoved] = useState<Post | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<PostStatus | null>(null);
  const [most, setMost] = useState<Partial<Record<PostStatus, number>>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  // A card moved with its arrows is drawn again in another column, so the keyboard goes with it.
  const follow = useRef<string | null>(null);
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!follow.current) return;
    board.current?.querySelector<HTMLElement>(`[data-post="${follow.current}"] a`)?.focus();
    follow.current = null;
  }, [moved]);
  const now = posts.map((post) => (moved?.id === post.id && moved.version >= post.version ? moved : post));
  const columns = boardColumns(now);
  const dragged = now.find((post) => post.id === dragging) ?? null;

  async function move(post: Post, status: PostStatus, byKey = false) {
    setDragging(null);
    setOver(null);
    if (saving || post.status === status) return;
    setSaving(true);
    setProblem(null);
    if (byKey) follow.current = post.id;
    setMoved({ ...post, status });
    try {
      const saved = await api<{ post: Post }>(`/api/marketing/posts/${post.id}`, { method: "PATCH", body: { organisationId, version: post.version, status, plannedOn: dayWith(status, post.plannedOn ?? "", todayInBrowser()) } });
      // Its own version goes with it, so it can be moved again straight away.
      if (byKey) follow.current = post.id;
      setMoved(saved.post);
      setSaid(`${post.title} moved to ${POST_STATUS_WORDS[status]}.`);
    } catch (caught) {
      if (byKey) follow.current = post.id;
      setMoved(null);
      setProblem(errorMessage(caught));
    } finally {
      setSaving(false);
      onMoved();
    }
  }
  const target = (status: PostStatus) =>
    edit
      ? {
          onDragOver: (event: DragEvent) => {
            if (!dragged) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            if (over !== status) setOver(status);
          },
          onDragLeave: (event: DragEvent) => {
            if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setOver(null);
          },
          onDrop: (event: DragEvent) => {
            event.preventDefault();
            if (dragged) void move(dragged, status);
          },
        }
      : {};
  const arrow = (post: Post, status: PostStatus | undefined, back: boolean) => {
    const Icon = back ? ChevronLeft : ChevronRight;
    const words = status ? `Move ${post.title} to ${POST_STATUS_WORDS[status]}` : "";
    return status ? <button type="button" disabled={saving} aria-label={words} title={POST_STATUS_WORDS[status]} onClick={() => void move(post, status, true)}><Icon size={16} aria-hidden="true" /></button> : <span />;
  };
  const card = (post: Post) => {
    // It went up on Instagram: its match is undone on its page.
    const canMove = edit && post.instagramId === null;
    const at = POST_STATUSES.indexOf(post.status);
    const shots = post.status === "idea" || post.status === "drafted" ? shotLines(post.shots) : [];
    const day = post.postedOn ?? post.plannedOn;
    return (
      <div
        key={post.id}
        data-post={post.id}
        className={`${plan.card} ${own[post.type]} ${dragging === post.id ? own.held : ""}`}
        draggable={canMove && !saving}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", post.title);
          setDragging(post.id);
        }}
        onDragEnd={() => { setDragging(null); setOver(null); }}
      >
        <div className={styles.between}><KindBadge kind={post.type} /><PurposeMarks post={post} /></div>
        <Link href={`/marketing/posts/${post.id}`} draggable={false}>{post.title}</Link>
        {day || (post.toCheck && at < 2) ? <span className={styles.quiet}>{[day ? formatDate(day) : "", post.toCheck && at < 2 ? "To check" : ""].filter(Boolean).join(" · ")}</span> : null}
        {shots.length ? <ul aria-label="To film">{shots.map((line, index) => <li key={index}>{line}</li>)}</ul> : null}
        {canMove ? <div className={plan.arrows}>{arrow(post, POST_STATUSES[at - 1], true)}{arrow(post, POST_STATUSES[at + 1], false)}</div> : null}
      </div>
    );
  };
  return (
    <>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <p role="status" className={styles.said}>{said}</p>
      <div ref={board} className={plan.board}>
        {POST_STATUSES.map((status) => {
          const shown = most[status] ?? SOME;
          return (
            <section key={status} className={`${plan.lane} ${over === status ? styles.over : ""}`} aria-label={POST_STATUS_WORDS[status]} {...target(status)}>
              <h2>{POST_STATUS_WORDS[status]} <span className={styles.laneCount}>{columns[status].length}</span></h2>
              {columns[status].slice(0, shown).map(card)}
              {columns[status].length > shown ? <Button size="small" variant="secondary" onClick={() => setMost({ ...most, [status]: shown + SOME })}>Show more</Button> : null}
            </section>
          );
        })}
      </div>
    </>
  );
}
