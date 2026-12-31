"use client";

import Link from "next/link";
import { useApiData } from "@/components/hooks";
import { Button, Card, Empty, Notice, PageHeader, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { todayInBrowser } from "@/lib/format";
import type { MarketingFigures } from "@/lib/marketing/figures";
import { nextPlan } from "@/lib/marketing/next";
import { type PlanItem, planItems } from "@/lib/marketing/plan";
import { datesWords, NewPostButton, PlanCard, StatusBadge, useAds, useCampaigns, usePosts } from "./shared";
import { VERDICT_WORDS } from "@/lib/marketing/verdicts";
import { AskAiButton } from "./ai-brief";
import { BoostList } from "./working";
import { ViewTotals } from "./views";
import styles from "./marketing.module.css";

export function MarketingHome({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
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
  const jobs: Array<[string, PlanItem[]]> = [["Has this gone up?", gone], ["Put up today", next.putUp.filter((item) => !gone.includes(item))], ["Check what your AI made", next.check], ["Finish: its day is close or gone", next.finish]];
  const doing = jobs.some(([, list]) => list.length);
  const loaded = posts.data !== null && ads.data !== null;
  const starting = campaigns.data && loaded && campaigns.data.campaigns.length === 0 && all.length === 0;
  return (
    <>
      <PageHeader title="Marketing" actions={can("bookkeeper") ? <><AskAiButton organisationId={organisationId} /><NewPostButton organisationId={organisationId} /></> : null} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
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
        <Card title="To do">
          <div className={styles.columns}>
            {jobs.filter(([, list]) => list.length).map(([title, list]) => (
              <section key={title} aria-label={title}>
                <h3 className={styles.job}>{title}{list.length > 4 ? ` (4 of ${list.length})` : ""}</h3>
                {list.slice(0, 4).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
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
          {loaded && !next.coming.length ? <p className={ui.muted}>{doing ? "Nothing else planned." : "Nothing planned from today."}</p> : null}
          {next.coming.slice(0, 5).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
          {next.loose.length ? <h3 className={styles.small}>Still being made, no day yet</h3> : null}
          {next.loose.slice(0, 5).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
        </Card>
      </div>
    </>
  );
}
