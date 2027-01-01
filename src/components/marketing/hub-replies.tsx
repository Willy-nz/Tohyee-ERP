"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Card, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import type { WaitingReplies } from "@/lib/marketing/replies";
import { waitedWords } from "@/lib/marketing/hub-rules";
import { keep, kept } from "./hub-timer";
import styles from "./hub.module.css";

const PLATFORM = { instagram: "Instagram", facebook: "Facebook" } as const;

/** The ones this person said need no reply, until the customer writes again. Kept in their browser. */
function readNoNeed(text: string | null): string[] {
  try {
    const found: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(found) ? found.filter((each): each is string => typeof each === "string").slice(-200) : [];
  } catch {
    return [];
  }
}

/** Customers waiting on an answer, the longest wait first (MKT35). Nothing when nobody is. */
export function ReplyCard({ organisationId }: { organisationId: string }) {
  const { data, error } = useApiData<WaitingReplies>("/api/marketing/replies", { organisationId });
  const { user } = useWorkspace();
  const place = `tohyee.marketing.no-reply.${organisationId}.${user.id}`;
  const [noNeed, setNoNeed] = useState<string[]>(() => readNoNeed(kept(place)));
  const [now] = useState(() => Date.now());
  if (error) return <Card title="Reply to"><Notice tone="error">{error}</Notice></Card>;
  const waiting = data?.replies.filter((reply) => !noNeed.includes(`${reply.conversationId} ${reply.last}`)) ?? [];
  if (!data || (!waiting.length && !data.more)) return null;
  const skip = (key: string) => {
    const next = [...noNeed, key].slice(-200);
    setNoNeed(next);
    keep(place, JSON.stringify(next));
  };
  return (
    <Card title="Reply to" href="/crm/messages">
      <div>
        {waiting.slice(0, 5).map((reply) => (
          <div key={reply.conversationId} className={styles.replyRow}>
          <Link href={`/crm/messages?conversation=${reply.conversationId}`} className={styles.reply}>
            <span><strong>{reply.name}</strong><span className={styles.quiet}>{PLATFORM[reply.platform]}</span></span>
            <span className={styles.waited}>{waitedWords(reply.since, now)}</span>
            <span className={styles.message}>{reply.words}</span>
          </Link>
          <button type="button" className={styles.icon} aria-label={`No reply needed: ${reply.name}`} title="No reply needed" onClick={() => skip(`${reply.conversationId} ${reply.last}`)}><X size={18} aria-hidden="true" /></button>
          </div>
        ))}
      </div>
      {data.more + Math.max(0, waiting.length - 5) ? <Link href="/crm/messages">{data.more + Math.max(0, waiting.length - 5)} more</Link> : null}
    </Card>
  );
}
