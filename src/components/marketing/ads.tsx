"use client";

import { useState } from "react";
import { Button, Empty, Notice, PageHeader } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { todayInBrowser } from "@/lib/format";
import { AD_CHANNELS, AD_CHANNEL_WORDS, type AdChannel, AD_STAGE_WORDS, AD_STAGES } from "@/lib/marketing/rules";
import { AskAiButton } from "./ai-brief";
import { AdCard, NewAdButton, useAds, useCampaigns } from "./shared";
import styles from "./marketing.module.css";

/** Every ad, in columns by how far along it is. */
export function Ads({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const today = todayInBrowser();
  const loaded = useAds(organisationId);
  const campaigns = useCampaigns(organisationId);
  const [campaignId, setCampaignId] = useState("");
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState("");
  const [review, setReview] = useState(false);
  const [view, setView] = useState<"board" | "gallery">("board");
  const all = loaded.data?.ads ?? [];
  const ads = all.filter((ad) => (!campaignId || ad.campaignId === campaignId) && (!channel || ad.channel === channel) && (!review || ad.toCheck) && `${ad.name} ${ad.headline} ${ad.body} ${ad.campaignName ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <PageHeader title="Ads" actions={can("bookkeeper") ? <><AskAiButton organisationId={organisationId} campaignId={campaignId} /><NewAdButton organisationId={organisationId} campaignId={campaignId || null} channel={(channel || "instagram") as AdChannel} /></> : null} />
      {!loaded.data && !loaded.error ? <p role="status">Loading ads…</p> : null}
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : null}
      {loaded.data && all.length === 0 ? <Empty picture="photo">No ads yet.</Empty> : null}
      {all.length ? (
        <>
          <div className={styles.toolbar}>
          <input type="search" aria-label="Search ads" placeholder="Search ads and captions…" value={query} onChange={(event) => setQuery(event.target.value)} />
          <select aria-label="Channel" value={channel} onChange={(event) => setChannel(event.target.value)}><option value="">All channels</option>{AD_CHANNELS.map((value) => <option key={value} value={value}>{AD_CHANNEL_WORDS[value]}</option>)}</select>
          <select aria-label="Campaign" className={styles.filter} value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
            <option value="">Every campaign</option>
            {(campaigns.data?.campaigns ?? []).map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
          </select>
          <label className={styles.inline}><input type="checkbox" checked={review} onChange={(event) => setReview(event.target.checked)} /> Needs review</label>
          <div className={styles.inline} role="group" aria-label="Ad view"><Button variant="secondary" aria-pressed={view === "board"} onClick={() => setView("board")}>Board</Button><Button variant="secondary" aria-pressed={view === "gallery"} onClick={() => setView("gallery")}>Gallery</Button></div>
          </div>
          <p className={styles.quiet} role="status">{ads.length} of {all.length} ads</p>
          {!ads.length ? <div className={styles.noResults}>No ads match these filters. <Button variant="secondary" onClick={() => { setQuery(""); setCampaignId(""); setChannel(""); setReview(false); }}>Clear filters</Button></div> : null}
          {view === "gallery" ? <div className={styles.gallery}>{ads.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}</div> : <div className={styles.board}>
            {AD_STAGES.map((stage) => {
              const all = ads.filter((ad) => ad.stage === stage);
              // A ready one whose day has gone is out of the way, but still there to copy.
              const gone = stage === "ready" ? all.filter((ad) => ad.plannedOn !== null && ad.plannedOn < today) : [];
              const here = all.filter((ad) => !gone.includes(ad));
              const laneTone = stage === "draft" ? styles.laneDraft : stage === "ready" ? styles.laneReady : "";
              return (
                <section key={stage} className={`${styles.lane} ${laneTone}`} aria-label={AD_STAGE_WORDS[stage]}>
                  <h2>{AD_STAGE_WORDS[stage]} <span className={styles.laneCount}>{here.length}</span></h2>
                  {!all.length ? <p className={styles.quiet}>No ads at this stage.</p> : null}
                  {here.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}
                  {gone.length ? <details className={styles.gone}><summary>Earlier ({gone.length})</summary>{gone.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} />)}</details> : null}
                </section>
              );
            })}
          </div>}
        </>
      ) : null}
    </>
  );
}
