"use client";

import Link from "next/link";
import { useApiData } from "@/components/hooks";
import { Button, Card, Empty, Notice, PageHeader, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { todayInBrowser } from "@/lib/format";
import type { Ad } from "@/lib/marketing/ads";
import type { MarketingFigures } from "@/lib/marketing/figures";
import { nextAds } from "@/lib/marketing/next";
import { AdCard, datesWords, NewAdButton, StatusBadge, useAds, useCampaigns } from "./shared";
import { VERDICT_WORDS } from "@/lib/marketing/verdicts";
import { AskAiButton } from "./ai-brief";
import { BoostList } from "./working";
import { ViewTotals } from "./views";
import styles from "./marketing.module.css";

export function MarketingHome({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const campaigns = useCampaigns(organisationId);
  const ads = useAds(organisationId);
  const figures = useApiData<{ figures: MarketingFigures }>("/api/marketing/views", { organisationId, days: 28 });
  const problem = campaigns.error ?? ads.error;
  const now = (campaigns.data?.campaigns ?? []).filter((campaign) => campaign.status !== "finished");
  const today = todayInBrowser();
  const all = ads.data?.ads ?? [];
  const todo = nextAds(all, today);
  const jobs: Array<[string, Ad[]]> = [["Put up today", todo.putUp], ["Check what your AI made", todo.check], ["Finish: its day is close or gone", todo.finish]];
  // What's to do is shown above, so it isn't shown again as coming up.
  const listed = new Set(Object.values(todo).flat());
  const next = all.filter((ad) => ad.plannedOn !== null && ad.plannedOn >= today && !listed.has(ad)).slice(0, 5);
  const starting = campaigns.data && ads.data && campaigns.data.campaigns.length === 0 && all.length === 0;
  const unplanned = all.filter((ad) => ad.plannedOn === null && ad.stage !== "ready" && !ad.toCheck).slice(0, 5);
  return (
    <>
      <PageHeader title="Marketing" actions={can("bookkeeper") ? <><AskAiButton organisationId={organisationId} /><NewAdButton organisationId={organisationId} /></> : null} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {starting && can("bookkeeper") ? (
        <Card title="Getting started">
          <ol className={styles.steps}>
            <li><Link href="/marketing/brand">Say how your brand sounds</Link>, so ads sound like you.</li>
            <li><Link href="/marketing/campaigns">Plan a campaign</Link>: who it&apos;s for, what it says and the dates.</li>
            <li>Make its ads yourself, or with your AI.</li>
            {figures.data?.figures.views.length ? null : <li><Link href="/analytics/sources">Connect Facebook, Instagram or Google</Link> to see what&apos;s working.</li>}
          </ol>
        </Card>
      ) : null}
      {jobs.some(([, list]) => list.length) ? (
        <Card title="To do">
          <div className={styles.columns}>
            {jobs.filter(([, list]) => list.length).map(([title, list]) => (
              <section key={title} aria-label={title}>
                <h3 className={styles.job}>{title}{list.length > 4 ? ` (4 of ${list.length})` : ""}</h3>
                {list.slice(0, 4).map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}
              </section>
            ))}
          </div>
        </Card>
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
          {ads.data && next.length === 0 ? <p className={ui.muted}>{listed.size ? "Nothing else planned." : "No ads planned from today."}</p> : null}
          {next.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}
          {unplanned.length ? <h3 className={styles.small}>Still being made, no day yet</h3> : null}
          {unplanned.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}
        </Card>
      </div>
    </>
  );
}
