"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Notice, PageHeader } from "@/components/ui";
import { todayInBrowser } from "@/lib/format";
import { AD_CHANNEL_WORDS, monthWeeks, shiftMonth } from "@/lib/marketing/rules";
import { datesWords, useAds, useCampaigns } from "./shared";
import styles from "./marketing.module.css";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A month of planned ads, with the campaigns running through it. */
export function MarketingCalendar({ organisationId }: { organisationId: string }) {
  const today = todayInBrowser();
  const [month, setMonth] = useState(today.slice(0, 7));
  const ads = useAds(organisationId);
  const campaigns = useCampaigns(organisationId);
  const problem = ads.error ?? campaigns.error;
  const title = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-NZ", { month: "long", year: "numeric", timeZone: "UTC" });
  const running = (campaigns.data?.campaigns ?? []).filter((campaign) => (campaign.startDate || campaign.endDate) && (campaign.startDate ?? "0000") <= `${month}-31` && (campaign.endDate ?? "9999") >= `${month}-01`);
  return (
    <>
      <PageHeader
        title={title}
        actions={
          <>
            <Button variant="secondary" aria-label="Month before" onClick={() => setMonth(shiftMonth(month, -1))}>‹</Button>
            <Button variant="secondary" onClick={() => setMonth(today.slice(0, 7))}>Today</Button>
            <Button variant="secondary" aria-label="Month after" onClick={() => setMonth(shiftMonth(month, 1))}>›</Button>
          </>
        }
      />
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {running.length ? (
        <ul className={styles.running} aria-label="Campaigns this month">
          {running.map((campaign) => <li key={campaign.id}><Link href={`/marketing/campaigns/${campaign.id}`}><strong>{campaign.name}</strong> <span className={styles.quiet}>{datesWords(campaign.startDate, campaign.endDate)}</span></Link></li>)}
        </ul>
      ) : null}
      <div className={styles.month}>
        {DAYS.map((day) => <div key={day} className={styles.dayName} aria-hidden="true">{day}</div>)}
        {monthWeeks(month).flat().map((date) => {
          const here = (ads.data?.ads ?? []).filter((ad) => ad.plannedOn === date);
          const inside = date.startsWith(month);
          return (
            <div key={date} className={`${styles.day} ${inside ? "" : styles.outside} ${here.length ? "" : styles.free}`} aria-current={date === today ? "date" : undefined}>
              <span className={styles.dayNumber}><span className={styles.dayWord}>{DAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7]} </span>{Number(date.slice(8))}</span>
              {here.map((ad) => <Link key={ad.id} href={`/marketing/ads/${ad.id}`} style={{ borderLeftColor: ad.colour }} title={`${ad.name}, ${AD_CHANNEL_WORDS[ad.channel]}`}>{ad.name}</Link>)}
            </div>
          );
        })}
      </div>
    </>
  );
}
