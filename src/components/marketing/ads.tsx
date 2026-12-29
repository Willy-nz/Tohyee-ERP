"use client";

import { useState } from "react";
import { Empty, Notice, PageHeader } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { AD_STAGE_WORDS, AD_STAGES } from "@/lib/marketing/rules";
import { AdCard, NewAdButton, useAds, useCampaigns } from "./shared";
import styles from "./marketing.module.css";

/** Every ad, in columns by how far along it is. */
export function Ads({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const loaded = useAds(organisationId);
  const campaigns = useCampaigns(organisationId);
  const [campaignId, setCampaignId] = useState("");
  const all = loaded.data?.ads ?? [];
  const ads = all.filter((ad) => !campaignId || ad.campaignId === campaignId);
  return (
    <>
      <PageHeader title="Ads" actions={can("bookkeeper") ? <NewAdButton organisationId={organisationId} campaignId={campaignId || null} /> : null} />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : null}
      {loaded.data && all.length === 0 ? <Empty picture="photo">No ads yet.</Empty> : null}
      {all.length ? (
        <>
          <select aria-label="Campaign" className={styles.filter} value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
            <option value="">Every campaign</option>
            {(campaigns.data?.campaigns ?? []).map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
          </select>
          <div className={styles.board}>
            {AD_STAGES.map((stage) => {
              const here = ads.filter((ad) => ad.stage === stage);
              return (
                <section key={stage} className={styles.lane} aria-label={AD_STAGE_WORDS[stage]}>
                  <h2>{AD_STAGE_WORDS[stage]} <span className={styles.quiet}>{here.length}</span></h2>
                  {here.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}
                </section>
              );
            })}
          </div>
        </>
      ) : null}
    </>
  );
}
