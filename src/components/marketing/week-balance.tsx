"use client";

import { MessageSquareQuote } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, FormError } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { todayInBrowser } from "@/lib/format";
import { targetWords, weekBalance } from "@/lib/marketing/balance";
import { POST_JOB_WORDS, POST_JOBS } from "@/lib/marketing/content-rules";
import type { Post } from "@/lib/marketing/posts";
import { JOB_ICONS } from "./purpose";
import styles from "./marketing.module.css";
import plan from "./plan.module.css";

/** What a week's posts are for, and how many are wanted (MKT36, MKT37). `day`: any day in the week, or this week. `posts`: the ones already loaded, or it loads them. */
export function WeekBalance({ organisationId, day, posts }: { organisationId: string; day?: string; posts?: Post[] }) {
  const { can } = useWorkspace();
  const today = todayInBrowser();
  const loaded = useApiData<{ posts: Post[] }>(posts ? null : "/api/marketing/posts", { organisationId });
  const target = useApiData<{ postsAWeek: number | null }>("/api/marketing/posts/target", { organisationId });
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const all = posts ?? loaded.data?.posts;
  const problem = error ?? loaded.error ?? target.error;
  if (!all || !target.data) return problem ? <Card title="Balance"><FormError error={problem} /></Card> : null;
  const wanted = target.data.postsAWeek;
  const balance = weekBalance(all, day ?? today, today);
  const when = today >= balance.from && today <= balance.to ? "this week" : "that week";

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/marketing/posts/target", { method: "PATCH", body: { organisationId, postsAWeek: typed?.trim() ? Number(typed) : null } });
      setTyped(null);
      target.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card
      title={targetWords(balance.posts, wanted, when)}
      actions={can("bookkeeper") && typed === null ? <Button size="small" variant="secondary" onClick={() => setTyped(wanted === null ? "" : String(wanted))}>{wanted === null ? "Set a target" : "Change target"}</Button> : undefined}
    >
      <FormError error={problem} />
      {typed !== null ? (
        <form className={plan.target} onSubmit={(event) => void save(event)}>
          <label>Posts a week <input type="number" min={1} max={50} autoFocus value={typed} onChange={(event) => setTyped(event.target.value)} /></label>
          <Button size="small" type="submit" disabled={busy}>Save</Button>
          <Button size="small" variant="secondary" disabled={busy} onClick={() => setTyped(null)}>Cancel</Button>
        </form>
      ) : null}
      <ul className={plan.balance}>
        {POST_JOBS.map((job) => {
          const Icon = JOB_ICONS[job];
          return <li key={job}><Icon size={16} aria-hidden="true" /><strong>{balance.jobs[job]}</strong> {POST_JOB_WORDS[job]}</li>;
        })}
        <li><MessageSquareQuote size={16} aria-hidden="true" /><strong>{balance.socialProof}</strong> Social proof</li>
        {balance.unsaid ? <li className={styles.quiet}><strong>{balance.unsaid}</strong> Not said</li> : null}
      </ul>
      {balance.lines.map((line) => <p key={line} className={plan.line}>{line}</p>)}
    </Card>
  );
}
