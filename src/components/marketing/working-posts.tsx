"use client";

import Link from "next/link";
import { useState } from "react";
import { InfoTip } from "@/components/info-tip";
import { Badge, Button, Card, ui } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { inCommon, type RankedPost, WORK_KIND_WORDS, WORK_KINDS, WORK_VERDICT_WORDS, type WorkKind, type WorkVerdict } from "@/lib/marketing/working-rules";
import { type BoostChoice, boostedWords, BoostedMark, ChooseBoosted } from "./post-results";
import { whole } from "./shared";
import shared from "./marketing.module.css";
import styles from "./reviews.module.css";

const TONES: Record<WorkVerdict, "green" | "amber" | "neutral" | "blue"> = { well: "green", usual: "neutral", low: "amber", early: "blue", unknown: "neutral" };
const FIGURES = [["views", "views"], ["likes", "likes"], ["comments", "comments"], ["saves", "saves"], ["shares", "shares"], ["follows", "follows"], ["profileVisits", "profile visits"]] as const;
const SHOWN = 10;
const LOW_SHOWN = 5;

/** Every post from best to worst against what's usual for its kind (MKT45). */
export function RankedPosts({ posts, days }: { posts: RankedPost[]; days: number }) {
  const [kind, setKind] = useState<WorkKind | "">("");
  const [which, setWhich] = useState<BoostChoice>("all");
  const [all, setAll] = useState(false);
  const inside = posts.filter((post) => post.daysAgo <= days);
  const kinds = WORK_KINDS.filter((each) => inside.some((post) => post.kind === each));
  // A kind with nothing in a shorter period isn't left chosen.
  const chosen = kind && kinds.includes(kind) ? kind : "";
  const ofKind = inside.filter((post) => !chosen || post.kind === chosen);
  const split = inside.some((post) => post.boosted);
  const list = ofKind.filter((post) => !split || which === "all" || (which === "boosted" ? post.boosted : post.boosted === null));
  const low = list.filter((post) => post.verdict === "low").reverse().slice(0, LOW_SHOWN);
  const best = all ? list : list.filter((post) => post.verdict !== "low").slice(0, SHOWN);
  const common = inCommon(ofKind).filter((each) => !(chosen && each.what === "kind"));
  if (!inside.length) return <Card title="Your posts"><p className={ui.muted}>No posts in these days.</p></Card>;
  return (
    <Card
      title="Your posts, best first"
      actions={<InfoTip label="How posts are ranked">By how many times the usual views for that kind of post. The usual is the middle of your own over 90 days, leaving out boosted ones, and needs 5 of a kind. 1.5 times or more did well; two thirds or less didn&apos;t land. The first 3 days are too early to say.</InfoTip>}
    >
      <div className={styles.filters}>
        {kinds.length > 1 ? (
          <select aria-label="Kind of post" value={chosen} onChange={(event) => setKind(event.target.value as WorkKind | "")}>
            <option value="">All kinds</option>
            {kinds.map((each) => <option key={each} value={each}>{WORK_KIND_WORDS[each]}s</option>)}
          </select>
        ) : null}
        {split ? <ChooseBoosted value={which} onChange={setWhich} /> : null}
      </div>
      {list.length ? <ul className={styles.list}>{best.map((post) => <Row key={post.id} post={post} />)}</ul> : <p className={ui.muted}>None in these days.</p>}
      {!all && low.length ? <><h3 className={shared.small}>Didn&apos;t land</h3><ul className={styles.list}>{low.map((post) => <Row key={post.id} post={post} />)}</ul></> : null}
      {list.length > best.length + (all ? 0 : low.length) || all ? <div className={ui.actions}><Button size="small" variant="secondary" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</Button></div> : null}
      {common.length ? (
        <>
          <h3 className={shared.small}>What the best had in common</h3>
          <ul className={styles.plain}>{common.map((each) => <li key={each.what}><strong>{each.words}:</strong> {each.best} of the best {each.ofBest}, {each.all} of all {each.ofAll}</li>)}</ul>
        </>
      ) : null}
    </Card>
  );
}

function Row({ post }: { post: RankedPost }) {
  const words = post.words.trim().split("\n")[0].slice(0, 120) || "No words";
  return (
    <li className={styles.post}>
      <span className={styles.times}>{post.times ? <>{post.times}<span aria-hidden="true">×</span><span className={shared.said}> times your usual</span></> : "–"}</span>
      <div className={styles.words}>
        <strong>{post.link ? <a href={post.link} target="_blank" rel="noopener noreferrer">{words}</a> : words}</strong>
        <p className={styles.line}>
          <span className={shared.quiet}>{WORK_KIND_WORDS[post.kind]}, {formatDate(post.date)}</span>
          {post.boosted ? <BoostedMark boosted={post.boosted} /> : <Badge tone={TONES[post.verdict]}>{WORK_VERDICT_WORDS[post.verdict]}</Badge>}
        </p>
        <p className={styles.figures}>{FIGURES.map(([key, label]) => (post[key] === null ? null : <span key={key}><strong>{whole(post[key])}</strong> {label}</span>))}</p>
        {post.boosted ? <p className={shared.quiet}>{boostedWords(post.boosted)}</p> : null}
        {post.cardId ? <p className={styles.line}><Link href={`/marketing/posts/${post.cardId}?make=like`}>Make more like this</Link><Link href={`/marketing/posts/${post.cardId}?make=later`}>Make it again later</Link></p> : null}
      </div>
    </li>
  );
}
