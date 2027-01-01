"use client";

import { MessageSquareHeart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { ReviewsAnswer, ReviewsStatus, ScoredIdea } from "@/lib/marketing/reviews";
import { Stars } from "./reviews-parts";
import shared from "./marketing.module.css";
import styles from "./reviews.module.css";

const SHOWN = 10;
const when = (at: string) => `${formatDate(new Intl.DateTimeFormat("en-CA").format(new Date(at)))}, ${new Date(at).toLocaleTimeString("en-NZ", { hour: "numeric", minute: "2-digit" })}`;

/** "Check for new reviews": looks in the connected store and adds what's new, with no AI (MKT42). On Ideas, and a card for Marketing's home page. */
export function ReviewsCheck({ organisationId, onAdded }: { organisationId: string; onAdded?: () => void }) {
  const { can } = useWorkspace();
  const status = useApiData<{ status: ReviewsStatus }>("/api/marketing/reviews", { organisationId });
  const [answer, setAnswer] = useState<ReviewsAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function look() {
    setBusy(true);
    setError(null);
    setAnswer(null);
    try {
      const { result } = await api<{ result: ReviewsAnswer }>("/api/marketing/reviews", { method: "POST", body: { organisationId } });
      setAnswer(result);
      if (result.added.length || result.filled) onAdded?.();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
      status.reload();
    }
  }

  const now = status.data?.status;
  const problem = error ?? status.error;
  const before = answer || problem ? null : now?.lastProblem;
  return (
    <Card title="Reviews">
      <div className={styles.look}>
        {can("bookkeeper") && now?.connected ? <Button disabled={busy} onClick={() => void look()}><MessageSquareHeart size={16} aria-hidden="true" /> {busy ? "Looking…" : "Check for new reviews"}</Button> : null}
        {now && !now.connected ? <Link href="/operations/settings/sales-platforms">Connect your Shopify store</Link> : null}
        {now?.lastLookedAt ? <span className={shared.quiet}>Last looked {when(now.lastLookedAt)}</span> : null}
      </div>
      <div role="status">
        {answer ? <p><strong>{answer.added.length ? `${answer.added.length} new` : "Nothing new"}</strong>{answer.filled ? ` · ${answer.filled} you already had now ${answer.filled === 1 ? "has its" : "have their"} date and stars` : ""}</p> : null}
      </div>
      {answer?.tooLong.length ? <Notice tone="warning">Too long to bring in: {answer.tooLong.map(({ saidBy, product }) => [saidBy || "No name", product].filter(Boolean).join(", ")).join("; ")}</Notice> : null}
      {problem && !busy ? <Notice tone="error">{problem}</Notice> : null}
      {before && !busy ? <p className={shared.quiet}>{before}</p> : null}
      {answer?.added.length ? (
        <ul className={styles.list}>
          {answer.added.slice(0, SHOWN).map((idea, at) => <li key={idea.id}><Found idea={idea} best={at === 0 && idea.strength.strong} /></li>)}
          {answer.added.length > SHOWN ? <li className={shared.quiet}>And {answer.added.length - SHOWN} more.</li> : null}
        </ul>
      ) : null}
    </Card>
  );
}

function Found({ idea, best }: { idea: ScoredIdea; best: boolean }) {
  return (
    <div className={styles.review}>
      <div className={styles.line}><Stars count={idea.stars} /><span className={shared.quiet}>{[best ? "Strongest" : "", idea.saidBy, idea.product].filter(Boolean).join(" · ")}</span></div>
      <blockquote className={styles.quote}>{idea.strength.quote}</blockquote>
      <p className={shared.quiet}>{idea.strength.why.join(" · ")}</p>
    </div>
  );
}
