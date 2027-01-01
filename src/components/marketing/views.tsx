"use client";

import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Card, Notice, PageHeader, ui } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import type { MarketingFigures, ViewSource } from "@/lib/marketing/figures";
import { PAID_SOURCE_WORDS, VIEW_PERIODS, type ViewPeriod } from "@/lib/marketing/rules";
import { cmp, dec, divide, toFixedString } from "@/lib/money/decimal";
import { type BoostChoice, BoostedMark, ChooseBoosted } from "./post-results";
import { POST_SOURCE_WORDS, whole } from "./shared";
import styles from "./marketing.module.css";

export const SOURCE_WORDS: Record<ViewSource, string> = { instagram: "Instagram views", facebook: "Facebook views", youtube: "YouTube views", website: "Website page views" };
const SOURCE_NAMES: Record<ViewSource, string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", website: "Website" };

/** Each place's views, against the same number of days before. */
export function ViewTotals({ figures }: { figures: MarketingFigures }) {
  if (!figures.analyticsOn) return <p className={ui.muted}>Views come from Analytics, which is off. An admin can turn it on in Settings › Modules.</p>;
  if (figures.views.length === 0) return <p className={ui.muted}>Nothing connected yet. Connect Facebook and Instagram, or your website, in <Link href="/analytics/sources">Analytics › Data sources</Link>.</p>;
  return (
    <div className={styles.stats}>
      {figures.views.map((entry) => {
        const change = entry.before ? Math.round(((entry.views - entry.before) / entry.before) * 100) : null;
        return (
          <div key={entry.source} className={styles.figure}>
            <span className={styles.quiet}>{SOURCE_WORDS[entry.source]}</span>
            <strong>{whole(entry.views)}</strong>
            <span className={change !== null && change < 0 ? `${styles.trend} ${styles.down}` : change ? `${styles.trend} ${styles.up}` : styles.quiet}>{change === null ? "No earlier days to compare" : change === 0 ? "Same as before" : `${change > 0 ? "Up" : "Down"} ${Math.abs(change)}%`}</span>
            {entry.loadedTo < figures.to ? <span className={styles.quiet}>Loaded to {formatDate(entry.loadedTo)}</span> : null}
          </div>
        );
      })}
    </div>
  );
}

function DailyViews({ figures, source }: { figures: MarketingFigures; source: ViewSource }) {
  const most = Math.max(1, ...figures.days.map((day) => day[source] ?? 0));
  const total = figures.views.find((entry) => entry.source === source)?.views ?? 0;
  return (
    <figure className={styles.daily}>
      <figcaption>{SOURCE_NAMES[source]} <span className={styles.quiet}>most in a day: {whole(most === 1 && total === 0 ? 0 : most)}</span></figcaption>
      <div className={styles.bars} role="img" aria-label={`${SOURCE_WORDS[source]} each day from ${formatDate(figures.from)} to ${formatDate(figures.to)}: ${whole(total)} in all`}>
        {figures.days.map((day) => <span key={day.date} title={`${formatDate(day.date)}: ${day[source] === undefined ? "not loaded" : whole(day[source])}`} style={{ height: `${Math.max(day[source] ? 2 : 0, ((day[source] ?? 0) / most) * 100)}%` }} />)}
      </div>
      <div className={styles.between}><span className={styles.quiet}>{formatDate(figures.from)}</span><span className={styles.quiet}>{formatDate(figures.to)}</span></div>
    </figure>
  );
}

export function Views({ organisationId }: { organisationId: string }) {
  const [days, setDays] = useState<ViewPeriod>(28);
  const loaded = useApiData<{ figures: MarketingFigures }>("/api/marketing/views", { organisationId, days });
  const figures = loaded.data?.figures;
  const [which, setWhich] = useState<BoostChoice>("all");
  const split = Boolean(figures && (figures.boostedPosts.length || figures.notBoostedPosts.length));
  const posts = !figures ? [] : !split || which === "all" ? figures.posts : which === "boosted" ? figures.boostedPosts : figures.notBoostedPosts;
  return (
    <>
      <PageHeader
        title="Views"
        actions={
          <select aria-label="How far back" value={days} onChange={(event) => setDays(Number(event.target.value) as ViewPeriod)}>
            {VIEW_PERIODS.map((period) => <option key={period} value={period}>Last {period} days</option>)}
          </select>
        }
      />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : null}
      {!figures && !loaded.error ? <p role="status">Loading…</p> : null}
      {figures ? (
        <>
          <Card>
            <ViewTotals figures={figures} />
            {figures.views.map((entry) => <DailyViews key={entry.source} figures={figures} source={entry.source} />)}
          </Card>
          {figures.posts.length ? (
            <Card title="Posts people saw most" actions={split ? <ChooseBoosted value={which} onChange={setWhich} /> : undefined}>
              {posts.length ? null : <p className={ui.muted}>None in these days.</p>}
              <div className={ui.tableWrap}>
                <table className={ui.table}>
                  <thead><tr><th>Post</th><th>Where</th><th>Posted</th><th className={ui.num}>Views</th><th className={ui.num}>Likes and reactions</th></tr></thead>
                  <tbody>
                    {posts.map((post, index) => {
                      const words = post.words.trim().slice(0, 90) || "No words";
                      return (
                        <tr key={index}>
                          <td>{post.link ? <a href={post.link} target="_blank" rel="noreferrer">{words}</a> : words}<BoostedMark boosted={post.boosted} /></td>
                          <td>{POST_SOURCE_WORDS[post.source]}</td>
                          <td>{formatDate(post.date)}</td>
                          <td className={ui.num}>{whole(post.views)}</td>
                          <td className={ui.num}>{whole(post.reactions)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
          {figures.paid.length ? (
            <Card title="Paid campaigns">
              <div className={ui.tableWrap}>
                <table className={ui.table}>
                  <thead><tr><th>Campaign</th><th>Where</th><th className={ui.num}>Spent</th><th className={ui.num}>Times shown</th><th className={ui.num}>Clicks</th><th className={ui.num}>Each click cost</th></tr></thead>
                  <tbody>
                    {figures.paid.map((row) => (
                      <tr key={`${row.source}:${row.id}:${row.currency}`}>
                        <td>{row.name}</td>
                        <td>{PAID_SOURCE_WORDS[row.source]}</td>
                        <td className={ui.num}>{row.currency} {formatMoney(row.spend)}</td>
                        <td className={ui.num}>{whole(row.views)}</td>
                        <td className={ui.num}>{whole(row.clicks)}</td>
                        <td className={ui.num}>{row.clicks > 0 && cmp(dec(row.spend), dec("0")) > 0 ? `${row.currency} ${formatMoney(toFixedString(divide(dec(row.spend), dec(String(row.clicks)), 2), 2))}` : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </>
  );
}
