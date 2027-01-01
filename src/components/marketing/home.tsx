"use client";

import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, Empty, Notice, PageHeader, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { todayInBrowser } from "@/lib/format";
import type { MarketingFigures } from "@/lib/marketing/figures";
import { nextPlan } from "@/lib/marketing/next";
import { type PlanItem, planItems } from "@/lib/marketing/plan";
import { datesWords, NewPostButton, PlanCard, StatusBadge, useAds, useCampaigns, usePosts, whole } from "./shared";
import { VERDICT_WORDS } from "@/lib/marketing/verdicts";
import { AskAiButton } from "./ai-brief";
import { BoostList } from "./working";
import { SOURCE_WORDS, ViewTotals } from "./views";
import styles from "./marketing.module.css";

export function MarketingHome({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  /** The to-do list shown in full, by its name. */
  const [shownAll, setShownAll] = useState<string | null>(null);
  const campaigns = useCampaigns(organisationId);
  const posts = usePosts(organisationId);
  const ads = useAds(organisationId);
  const figures = useApiData<{ figures: MarketingFigures }>("/api/marketing/views", { organisationId, days: 28 });
  const suggested = useApiData<{ postIds: string[] }>("/api/marketing/posts/suggested", { organisationId });
  const problem = campaigns.error ?? posts.error ?? ads.error;
  const now = (campaigns.data?.campaigns ?? []).filter((campaign) => campaign.status !== "finished");
  const all = planItems(posts.data?.posts ?? [], ads.data?.ads ?? []);
  const next = nextPlan(all, todayInBrowser());
  const up = new Set(suggested.data?.postIds ?? []);
  const gone = all.filter((item) => item.post && up.has(item.post.id));
  const jobs: Array<[string, PlanItem[], boolean]> = [
    ["Has this gone up?", gone, true],
    ["Put up today", next.putUp.filter((item) => !gone.includes(item)), false],
    ["Check what your AI made", next.check, false],
    ["Finish: its day is close or gone", next.finish, true],
  ];
  const todoCount = jobs.reduce((sum, [, list]) => sum + list.length, 0);
  const doing = todoCount > 0;
  const loaded = posts.data !== null && ads.data !== null;
  const starting = campaigns.data && loaded && campaigns.data.campaigns.length === 0 && all.length === 0;
  const runningCount = now.filter((campaign) => campaign.status === "active").length;
  // One place's views: a view on Instagram and a page view on the website don't add up to anything.
  const seen = figures.data?.figures.views[0] ?? null;
  return (
    <>
      <PageHeader title="Marketing" actions={can("bookkeeper") ? <><AskAiButton organisationId={organisationId} /><NewPostButton organisationId={organisationId} /></> : null} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {!starting && loaded ? (
        <section className={styles.pulse} aria-label="Marketing overview">
          <Link href={doing ? "#to-do" : "/marketing/calendar"} className={`${styles.pulseCard} ${doing ? styles.pulseAttention : styles.pulseAccent}`}>
            <span className={styles.pulseLabel}>To do</span>
            <span className={styles.pulseValue}>{todoCount}</span>
            <span className={styles.pulseNote}>{doing ? "Posts and ads needing action" : "All caught up"}</span>
          </Link>
          <Link href="/marketing/calendar" className={styles.pulseCard}>
            <span className={styles.pulseLabel}>Coming up</span>
            <span className={styles.pulseValue}>{next.coming.length}</span>
            <span className={styles.pulseNote}>{next.loose.length ? `${next.loose.length} without a day yet` : next.coming.length ? "On the calendar" : "Nothing planned yet"}</span>
          </Link>
          <Link href="/marketing/campaigns" className={styles.pulseCard}>
            <span className={styles.pulseLabel}>Campaigns</span>
            <span className={styles.pulseValue}>{now.length}</span>
            <span className={styles.pulseNote}>{runningCount ? `${runningCount} running now` : now.length ? "None running yet" : "None planned yet"}</span>
          </Link>
          <Link href="/marketing/views" className={styles.pulseCard}>
            <span className={styles.pulseLabel}>{seen ? SOURCE_WORDS[seen.source] : "Views"}</span>
            <span className={styles.pulseValue}>{seen ? whole(seen.views) : "—"}</span>
            <span className={styles.pulseNote}>{seen ? "Last 28 days" : figures.error ? "Couldn't be loaded" : figures.data ? "Connect in Analytics" : "Loading…"}</span>
          </Link>
        </section>
      ) : null}
      {starting && can("bookkeeper") ? (
        <Card title="Getting started">
          <ol className={styles.steps}>
            <li><Link href="/marketing/brand">Say how your brand sounds</Link>, so posts and ads sound like you.</li>
            <li><Link href="/marketing/campaigns">Plan a campaign</Link>: who it&apos;s for, what it says and the dates.</li>
            <li>Put posts and ads on the <Link href="/marketing/calendar">calendar</Link>, yourself or with your AI.</li>
            {figures.data?.figures.views.length ? null : <li><Link href="/analytics/sources">Connect Facebook, Instagram or Google</Link> to see what&apos;s working.</li>}
          </ol>
        </Card>
      ) : null}
      {doing ? (
        <div id="to-do" className={styles.todo}>
          <Card title="To do">
            <div className={styles.columns}>
              {jobs.filter(([, list]) => list.length).map(([title, list, warn]) => (
                <section key={title} aria-label={title}>
                  <h3 className={styles.job}>
                    <span className={styles.jobTitle}>
                      <span className={`${styles.jobDot} ${warn ? styles.jobDotWarn : ""}`} aria-hidden="true" />
                      {title}
                      <span className={styles.jobCount}>{list.length}</span>
                    </span>
                    {list.length > 4 ? <button type="button" className={styles.jobMore} aria-expanded={shownAll === title} onClick={() => setShownAll(shownAll === title ? null : title)}>{shownAll === title ? "Show fewer" : "Show all"}</button> : null}
                  </h3>
                  {(shownAll === title ? list : list.slice(0, 4)).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
                </section>
              ))}
            </div>
          </Card>
        </div>
      ) : null}
      <Card title="Views, last 28 days" href="/marketing/views">
        {figures.error ? <Notice tone="error">{figures.error}</Notice> : figures.data ? <ViewTotals figures={figures.data.figures} /> : <p role="status">Loading…</p>}
      </Card>
      {figures.data && (figures.data.figures.boost.length || figures.data.figures.ads.some((ad) => ad.verdict === "well" || ad.verdict === "costly")) ? (
        <Card title="What's working" href="/marketing/working">
          {figures.data.figures.boost.length ? <><h3 className={styles.small}>Worth boosting</h3><BoostList posts={figures.data.figures.boost} /></> : null}
          {(["well", "costly"] as const).map((verdict) => {
            const names = figures.data!.figures.ads.filter((ad) => ad.verdict === verdict).slice(0, 3).map((ad) => ad.name);
            return names.length ? <p key={verdict}><strong>{VERDICT_WORDS[verdict]}:</strong> {names.join(", ")}</p> : null;
          })}
        </Card>
      ) : null}
      <div className={styles.columns}>
        <Card title="Campaigns" href="/marketing/campaigns">
          {campaigns.data && now.length === 0 ? (
            <Empty picture="marketing">
              No campaigns on.
              {can("bookkeeper") ? <Link href="/marketing/campaigns"><Button variant="secondary" size="small" tabIndex={-1}>Plan one</Button></Link> : null}
            </Empty>
          ) : null}
          {now.map((campaign) => (
            <Link key={campaign.id} href={`/marketing/campaigns/${campaign.id}`} className={styles.row}>
              <span className={styles.adWords}>
                <strong>{campaign.name}</strong>
                <span className={styles.quiet}>{datesWords(campaign.startDate, campaign.endDate)}</span>
              </span>
              <StatusBadge status={campaign.status} />
            </Link>
          ))}
        </Card>
        <Card title="Coming up" href="/marketing/calendar">
          {loaded && !next.coming.length ? <p className={ui.muted}>{doing ? "Nothing else planned." : "Nothing planned from today."}</p> : null}
          {next.coming.slice(0, 5).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
          {next.loose.length ? <h3 className={styles.small}>Still being made, no day yet</h3> : null}
          {next.loose.slice(0, 5).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
        </Card>
      </div>
    </>
  );
}
