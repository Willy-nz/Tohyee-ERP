"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApiData } from "@/components/hooks";
import { InfoTip } from "@/components/info-tip";
import { Badge, Button, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import { POST_TYPE_WORDS } from "@/lib/marketing/content-rules";
import type { PostFound, PostResult } from "@/lib/marketing/post-results";
import type { Post } from "@/lib/marketing/posts";
import type { Boosted } from "@/lib/marketing/verdicts";
import { moneyIn, whole } from "./shared";
import styles from "./results.module.css";
import shared from "./marketing.module.css";

const FIGURES = [["reach", "Reach"], ["views", "Views"], ["likes", "Likes"], ["comments", "Comments"], ["saves", "Saves"], ["shares", "Shares"]] as const;

/** "NZD 20.00 spent, shown 3,000 times to 2,000 people". */
export function boostedWords(boosted: Boosted): string {
  const spent = boosted.spend.map((entry) => moneyIn(entry.amount, entry.currency)).join(" and ");
  return [spent ? `${spent} spent` : null, boosted.shown ? `${boosted.ads > 1 ? `${boosted.ads} ads ` : ""}shown ${whole(boosted.shown)} times${boosted.reach ? ` to ${whole(boosted.reach)} people` : ""}` : boosted.reach ? `seen by ${whole(boosted.reach)} people` : null].filter(Boolean).join(", ");
}

/** A choice between every post, those not boosted and those that were. */
export type BoostChoice = "all" | "not" | "boosted";
export function ChooseBoosted({ value, onChange }: { value: BoostChoice; onChange: (value: BoostChoice) => void }) {
  return (
    <span className={styles.choose} role="group" aria-label="Which posts">
      {([["all", "All"], ["not", "Not boosted"], ["boosted", "Boosted"]] as const).map(([key, words]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{words}</button>)}
    </span>
  );
}
export const BoostedMark = ({ boosted }: { boosted: Boosted | null | undefined }) => (boosted ? <span className={styles.mark} title={boostedWords(boosted)}><Badge tone="blue">Boosted</Badge></span> : null);

function against(views: number, usual: number, type: Post["type"]): string {
  const kind = `your usual ${POST_TYPE_WORDS[type].toLowerCase()} (${whole(Math.round(usual))} views)`;
  const times = views / usual;
  return times >= 0.95 && times < 1.05 ? `About the same views as ${kind}` : `${times.toFixed(1)} times the views of ${kind}`;
}

function Found({ found, type, usual }: { found: PostFound; type: Post["type"]; usual: number | null }) {
  return (
    <>
      <dl className={styles.figures}>
        {FIGURES.map(([key, words]) => <div key={key}><dt>{words}</dt><dd>{found[key] === null ? "–" : whole(found[key])}</dd></div>)}
      </dl>
      {usual && found.views !== null ? <p className={styles.line}>{against(found.views, usual, type)}</p> : null}
      {found.boosted ? (
        <p className={styles.line}>
          <Badge tone="blue">Boosted</Badge> {boostedWords(found.boosted)}
          <InfoTip label="What boosting changes">These are the ad&apos;s own figures. Meta leaves ads out of the views, likes and comments above. It doesn&apos;t say whether reach, saves and shares leave them out. The same person can see both, so don&apos;t add or subtract reach.</InfoTip>
        </p>
      ) : null}
    </>
  );
}

/** How a posted card did, or which Instagram post it might be (MKT24, MKT27). */
export function PostResults({ organisationId, post, onChanged }: { organisationId: string; post: Post; onChanged: (post: Post) => void }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const path = `/api/marketing/posts/${post.id}`;
  const loaded = useApiData<{ result: PostResult }>(`${path}/results`, { organisationId, type: post.type, plannedOn: post.plannedOn, instagramId: post.instagramId });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const result = loaded.data?.result;
  const sure = result?.state === "suggested" && result.sure && edit;

  async function change(work: () => Promise<{ post: Post }>) {
    setBusy(true);
    setError(null);
    try {
      onChanged((await work()).post);
      loaded.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  const answer = (instagramId: string, yes: boolean) => change(() => api(`${path}/match`, { method: "POST", body: { organisationId, instagramId, yes, version: post.version } }));
  const pasted = (address: string) => change(() => api(`${path}/match`, { method: "POST", body: { organisationId, link: address, version: post.version } }));

  // Sure of it: linked without asking.
  useEffect(() => {
    if (!sure) return;
    let gone = false;
    api<{ post: Post }>(`${path}/match`, { method: "POST", body: { organisationId } }).then(
      ({ post: linked }) => {
        if (!gone && linked.instagramId) onChanged(linked);
      },
      (caught) => {
        if (!gone) setError(errorMessage(caught));
      },
    );
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each card, whatever the page passes as onChanged
  }, [sure, path, organisationId]);

  const problem = error ?? loaded.error;
  if (problem && !result) return <Notice tone="error">{problem}</Notice>;
  if (!result || result.state === "by-hand") return null;
  // Before it's due to go up there's nothing to say.
  const due = post.status !== "idea" && post.status !== "drafted";
  if (result.state === "analytics-off") return due ? <p className={shared.quiet}>Results come from Analytics, which is off. An admin can turn it on in <Link href="/settings">Settings › Modules</Link>.</p> : null;
  if (result.state === "not-connected") return due ? <p className={shared.quiet}>To see how it did, connect Instagram in <Link href="/analytics/sources">Analytics › Data sources</Link>.</p> : null;
  const byHand = edit && due ? <PasteLink busy={busy} onPaste={pasted} /> : null;
  if (result.state === "waiting")
    return due ? (
      <section className={styles.results} aria-label="On Instagram">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {post.status === "posted" ? <p className={shared.quiet}>Not found on Instagram yet.</p> : null}
        {byHand}
      </section>
    ) : null;
  const found = result.found;
  const link = found?.link ? <a href={found.link} target="_blank" rel="noreferrer">See it on Instagram</a> : null;
  return (
    <section className={styles.results} aria-label="On Instagram">
      {error ? <Notice tone="error">{error}</Notice> : null}
      {result.state === "matched" ? (
        <>
          <div className={styles.head}>
            <h2>How it did</h2>
            {edit ? <Button size="small" variant="secondary" disabled={busy} onClick={() => void change(() => api(`${path}/match`, { method: "DELETE", query: { organisationId } }))}>Not this post</Button> : null}
          </div>
          {found ? <Found found={found} type={post.type} usual={result.usual} /> : <p className={shared.quiet}>Its figures aren&apos;t loaded.</p>}
          <p className={styles.line}>Posted {formatDate(post.postedOn)} {link}</p>
        </>
      ) : (
        <>
          <h2>{result.sure ? "This has gone up" : "Is this it?"}</h2>
          <p className={styles.words}>{result.found.caption || "No caption"}</p>
          <p className={styles.line}>Posted {formatDate(result.found.postedOn)} {link}</p>
          {edit ? (
            <div className={styles.line}>
              <Button size="small" disabled={busy} onClick={() => void answer(result.found.id, true)}>Yes</Button>
              <Button size="small" variant="secondary" disabled={busy} onClick={() => void answer(result.found.id, false)}>No</Button>
            </div>
          ) : null}
          {byHand}
        </>
      )}
    </section>
  );
}

/** For when Tohyee can't tell which post it became, or someone said no by mistake. */
function PasteLink({ busy, onPaste }: { busy: boolean; onPaste: (address: string) => Promise<void> }) {
  const [address, setAddress] = useState("");
  return (
    <details>
      <summary>Paste its Instagram link</summary>
      <form className={styles.line} onSubmit={(event) => { event.preventDefault(); void onPaste(address); }}>
        <input aria-label="Instagram link" inputMode="url" placeholder="https://www.instagram.com/p/…" value={address} required maxLength={500} onChange={(event) => setAddress(event.target.value)} />
        <Button type="submit" size="small" variant="secondary" disabled={busy}>Link it</Button>
      </form>
    </details>
  );
}
