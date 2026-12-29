"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Empty, Notice, PageHeader } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { formatMoney } from "@/lib/format";
import { CampaignForm } from "./campaign-form";
import { datesWords, StatusBadge, useCampaigns } from "./shared";
import styles from "./marketing.module.css";

export function Campaigns({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const router = useRouter();
  const loaded = useCampaigns(organisationId);
  const [adding, setAdding] = useState(false);
  const campaigns = loaded.data?.campaigns ?? [];
  return (
    <>
      <PageHeader title="Campaigns" actions={can("bookkeeper") && !adding ? <Button onClick={() => setAdding(true)}>New campaign</Button> : null} />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : null}
      {adding ? (
        <Card title="New campaign">
          <CampaignForm organisationId={organisationId} campaign={null} onCancel={() => setAdding(false)} onSaved={(campaign) => router.push(`/marketing/campaigns/${campaign.id}`)} />
        </Card>
      ) : null}
      {loaded.data && campaigns.length === 0 && !adding ? <Empty picture="marketing">No campaigns yet.</Empty> : null}
      <div className={styles.cards}>
        {campaigns.map((campaign) => (
          <Link key={campaign.id} href={`/marketing/campaigns/${campaign.id}`} className={styles.campaign}>
            <span className={styles.between}><strong>{campaign.name}</strong><StatusBadge status={campaign.status} /></span>
            <span className={styles.quiet}>{datesWords(campaign.startDate, campaign.endDate)}</span>
            {campaign.goal ? <span>{campaign.goal}</span> : null}
            <span className={styles.quiet}>
              {campaign.ads === 0 ? "No ads yet" : `${campaign.ads} ad${campaign.ads === 1 ? "" : "s"}, ${campaign.adsReady} ready`}
              {campaign.budget ? ` · Budget ${formatMoney(campaign.budget)}` : ""}
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
