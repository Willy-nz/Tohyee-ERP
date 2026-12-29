"use client";

import Link from "next/link";
import { useApiData } from "@/components/hooks";
import { Button, Card, Empty, Notice, PageHeader, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { todayInBrowser } from "@/lib/format";
import type { MarketingFigures } from "@/lib/marketing/figures";
import { AdCard, datesWords, NewAdButton, StatusBadge, useAds, useCampaigns } from "./shared";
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
  const next = all.filter((ad) => ad.plannedOn !== null && ad.plannedOn >= today).slice(0, 5);
  const unplanned = all.filter((ad) => ad.plannedOn === null && ad.stage !== "ready").slice(0, 5);
  return (
    <>
      <PageHeader title="Marketing" actions={can("bookkeeper") ? <NewAdButton organisationId={organisationId} /> : null} />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Card title="Views, last 28 days" href="/marketing/views">
        {figures.error ? <Notice tone="error">{figures.error}</Notice> : figures.data ? <ViewTotals figures={figures.data.figures} /> : <p role="status">Loading…</p>}
      </Card>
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
          {ads.data && next.length === 0 ? <p className={ui.muted}>No ads planned from today.</p> : null}
          {next.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}
          {unplanned.length ? <h3 className={styles.small}>Still being made, no day yet</h3> : null}
          {unplanned.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}
        </Card>
      </div>
    </>
  );
}
