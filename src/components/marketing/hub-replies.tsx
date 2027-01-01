"use client";

import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Card, Notice } from "@/components/ui";
import type { WaitingReplies } from "@/lib/marketing/replies";
import { waitedWords } from "@/lib/marketing/hub-rules";
import styles from "./hub.module.css";

const PLATFORM = { instagram: "Instagram", facebook: "Facebook" } as const;

/** Customers waiting on an answer, the longest wait first (MKT35). Nothing when nobody is. */
export function ReplyCard({ organisationId }: { organisationId: string }) {
  const { data, error } = useApiData<WaitingReplies>("/api/marketing/replies", { organisationId });
  const [now] = useState(() => Date.now());
  if (error) return <Card title="Reply to"><Notice tone="error">{error}</Notice></Card>;
  if (!data?.replies.length) return null;
  return (
    <Card title="Reply to" href="/crm/messages">
      <div>
        {data.replies.map((reply) => (
          <Link key={reply.conversationId} href={`/crm/messages?conversation=${reply.conversationId}`} className={styles.reply}>
            <span><strong>{reply.name}</strong><span className={styles.quiet}>{PLATFORM[reply.platform]}</span></span>
            <span className={styles.waited}>{waitedWords(reply.since, now)}</span>
            <span className={styles.message}>{reply.words}</span>
          </Link>
        ))}
      </div>
      {data.more ? <Link href="/crm/messages">{data.more} more</Link> : null}
    </Card>
  );
}
