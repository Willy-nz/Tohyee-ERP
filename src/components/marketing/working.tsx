"use client";

import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { InfoTip } from "@/components/info-tip";
import { Badge, Card, Notice, PageHeader, ui } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import type { MarketingFigures } from "@/lib/marketing/figures";
import { PAID_SOURCE_WORDS, VIEW_PERIODS, type ViewPeriod } from "@/lib/marketing/rules";
import { type Boost, ENOUGH_POSTS, FAIR_GO_VIEWS, type JudgedAd, type PostFigures, type Verdict, VERDICT_WORDS } from "@/lib/marketing/verdicts";
import { type BoostChoice, boostedWords, BoostedMark, ChooseBoosted } from "./post-results";
import { POST_SOURCE_WORDS, whole } from "./shared";
import styles from "./marketing.module.css";

const TONES: Record<Verdict, "green" | "red" | "neutral" | "blue"> = { well: "green", costly: "red", usual: "neutral", early: "blue", alone: "neutral" };
const WHAT_TO_DO: Partial<Record<Verdict, string>> = { well: "Worth more of the budget", costly: "Change it or stop it" };

/** Posts worth paying to boost, best first. */
export function BoostList({ posts }: { posts: Boost[] }) {
  return (
    <ul className={styles.boosts}>
      {posts.map((post) => {
        const words = post.words.trim().slice(0, 90) || "No words";
        return (
          <li key={`${post.source}:${post.date}:${post.words}`}>
            <strong>{post.link ? <a href={post.link} target="_blank" rel="noreferrer">{words}</a> : words}</strong>
            <span className={styles.quiet}>{POST_SOURCE_WORDS[post.source]}, {formatDate(post.date)}. {whole(post.views)} views, {post.timesUsual} times your usual.</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The posts seen most, with what the boosted ones cost (MKT27). */
function SeenMost({ figures }: { figures: MarketingFigures }) {
  const [which, setWhich] = useState<BoostChoice>("all");
  const split = figures.boostedPosts.length > 0 || figures.notBoostedPosts.length > 0;
  const posts: PostFigures[] = !split || which === "all" ? figures.posts : which === "boosted" ? figures.boostedPosts : figures.notBoostedPosts;
  if (!figures.posts.length) return null;
  return (
    <Card title="Posts people saw most" actions={split ? <ChooseBoosted value={which} onChange={setWhich} /> : undefined}>
      {posts.length ? (
        <ul className={styles.boosts}>
          {posts.map((post, index) => {
            const words = post.words.trim().slice(0, 90) || "No words";
            return (
              <li key={index}>
                <span><strong>{post.link ? <a href={post.link} target="_blank" rel="noreferrer">{words}</a> : words}</strong><BoostedMark boosted={post.boosted} /></span>
                <span className={styles.quiet}>{POST_SOURCE_WORDS[post.source]}, {formatDate(post.date)}. {whole(post.views)} views.{post.boosted ? ` Boosted: ${boostedWords(post.boosted)}.` : ""}</span>
              </li>
            );
          })}
        </ul>
      ) : <p className={ui.muted}>None in these days.</p>}
    </Card>
  );
}

export function AdVerdicts({ ads }: { ads: JudgedAd[] }) {
  return (
    <div className={ui.tableWrap}>
      <table className={ui.table}>
        <thead><tr><th>Ad</th><th>How it&apos;s doing</th><th className={ui.num}>Spent</th><th className={ui.num}>Times shown</th><th className={ui.num}>Clicks</th><th className={ui.num}>Results</th><th className={ui.num}>Cost each</th></tr></thead>
        <tbody>
          {ads.map((ad) => (
            <tr key={`${ad.source}:${ad.id}:${ad.currency}`}>
              <td><strong>{ad.name}</strong><div className={styles.quiet}>{PAID_SOURCE_WORDS[ad.source]}{ad.campaign ? `, ${ad.campaign}` : ""}</div></td>
              <td><Badge tone={TONES[ad.verdict]}>{VERDICT_WORDS[ad.verdict]}</Badge>{WHAT_TO_DO[ad.verdict] ? <div className={styles.quiet}>{WHAT_TO_DO[ad.verdict]}</div> : null}</td>
              <td className={ui.num}>{ad.currency} {formatMoney(ad.spend)}</td>
              <td className={ui.num}>{whole(ad.views)}</td>
              <td className={ui.num}>{whole(ad.clicks)}</td>
              <td className={ui.num}>{ad.results === null ? "–" : <>{whole(Number(ad.results))}{ad.resultType ? <div className={styles.quiet}>{ad.resultType}</div> : null}</>}</td>
              <td className={ui.num}>{ad.cost ? <>{ad.currency} {formatMoney(ad.cost)}<div className={styles.quiet}>a {ad.judgedOn}{ad.average ? `, usually ${formatMoney(ad.average)}` : ""}</div></> : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Which ads are doing well, which aren't, and what to boost (MKT10, MKT11). */
export function Working({ organisationId }: { organisationId: string }) {
  const [days, setDays] = useState<ViewPeriod>(28);
  const loaded = useApiData<{ figures: MarketingFigures }>("/api/marketing/views", { organisationId, days });
  const figures = loaded.data?.figures;
  return (
    <>
      <PageHeader
        title="What's working"
        actions={
          <select aria-label="How far back" value={days} onChange={(event) => setDays(Number(event.target.value) as ViewPeriod)}>
            {VIEW_PERIODS.map((period) => <option key={period} value={period}>Last {period} days</option>)}
          </select>
        }
      />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : null}
      {!figures && !loaded.error ? <p role="status">Loading…</p> : null}
      {figures && !figures.analyticsOn ? <Notice>This comes from Analytics, which is off. An admin can turn it on in Settings › Modules.</Notice> : null}
      {figures?.analyticsOn ? (
        <>
          <Card title="Worth boosting" actions={<InfoTip label="How these are picked">Posts seen at least one and a half times as often as your middle post in the same place over 90 days, and liked at least as readily. A place needs {ENOUGH_POSTS} posts first. Ones you&apos;ve boosted are left out. Tohyee doesn&apos;t boost them or spend anything.</InfoTip>}>
            {figures.boost.length ? <BoostList posts={figures.boost} /> : <p className={ui.muted}>{figures.posts.length ? "No post stands out in these days." : <>No posts loaded. Connect Facebook, Instagram or YouTube in <Link href="/analytics/sources">Analytics › Data sources</Link>.</>}</p>}
          </Card>
          <SeenMost figures={figures} />
          <Card title="Your ads" actions={<InfoTip label="How ads are judged">Each is compared with your own others in the same place, on what a click cost, or what a result cost when they all count the same thing. Three quarters of your average or less is doing well; one and a half times or more is costing more. Under {whole(FAIR_GO_VIEWS)} times shown is too early to say. Google Ads is by campaign. It can&apos;t see profit, so check before you stop one.</InfoTip>}>
            {figures.ads.length ? <AdVerdicts ads={figures.ads} /> : <p className={ui.muted}>No paid ads in these days.</p>}
          </Card>
        </>
      ) : null}
    </>
  );
}
