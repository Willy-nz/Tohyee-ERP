"use client";

import Link from "next/link";
import { Film } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Notice } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type { CampaignStatus } from "@/lib/crm/campaigns";
import { formatDate, formatMoney } from "@/lib/format";
import type { Ad } from "@/lib/marketing/ads";
import type { MarketingCampaign } from "@/lib/marketing/campaigns";
import { AD_CHANNEL_WORDS, AD_FORMAT_WORDS, AD_STAGE_WORDS, type AdChannel, type AdStage } from "@/lib/marketing/rules";
import type { PostFigures } from "@/lib/marketing/verdicts";
import styles from "./marketing.module.css";

export const STATUS_WORDS: Record<CampaignStatus, string> = { planned: "Planned", active: "Running", finished: "Finished" };
const STATUS_TONES = { planned: "blue", active: "green", finished: "neutral" } as const;
const STAGE_TONES = { idea: "neutral", draft: "amber", ready: "green" } as const;

export const StatusBadge = ({ status }: { status: CampaignStatus }) => <Badge tone={STATUS_TONES[status]}>{STATUS_WORDS[status]}</Badge>;
export const StageBadge = ({ stage }: { stage: AdStage }) => <Badge tone={STAGE_TONES[stage]}>{AD_STAGE_WORDS[stage]}</Badge>;

export const useCampaigns = (organisationId: string) => useApiData<{ campaigns: MarketingCampaign[] }>("/api/marketing/campaigns", { organisationId });
export const useAds = (organisationId: string) => useApiData<{ ads: Ad[] }>("/api/marketing/ads", { organisationId });

export function datesWords(from: string | null, to: string | null): string {
  if (from && to) return from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`;
  return from ? `From ${formatDate(from)}` : to ? `Until ${formatDate(to)}` : "No dates yet";
}
export const POST_SOURCE_WORDS: Record<PostFigures["source"], string> = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube" };
export const whole = (value: number) => value.toLocaleString("en-NZ");
export const moneyIn = (value: string, currency: string) => `${currency ? `${currency} ` : ""}${formatMoney(value)}`;
export const pictureUrl = (organisationId: string, ad: Pick<Ad, "id" | "pictureId">) => `/api/marketing/ads/${ad.id}/picture?organisationId=${encodeURIComponent(organisationId)}&v=${ad.pictureId}`;

/** An ad in a list: its picture or colour, what it is and when. */
export function AdCard({ organisationId, ad, showCampaign = true }: { organisationId: string; ad: Ad; showCampaign?: boolean }) {
  return (
    <Link href={`/marketing/ads/${ad.id}`} className={styles.ad}>
      <span className={styles.thumb} style={{ background: ad.colour }} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- a private picture from this server */}
        {ad.videoId && ad.format !== "words" ? <Film size={24} /> : ad.pictureId && ad.format !== "words" ? <img src={pictureUrl(organisationId, ad)} alt="" loading="lazy" /> : null}
      </span>
      <span className={styles.adWords}>
        <strong>{ad.name}</strong>
        <span className={styles.quiet}>{AD_CHANNEL_WORDS[ad.channel]} · {ad.videoId && ad.format !== "words" ? "Video" : AD_FORMAT_WORDS[ad.format]}</span>
        {showCampaign && ad.campaignName ? <span className={styles.quiet}>{ad.campaignName}</span> : null}
        {ad.plannedOn ? <span className={styles.quiet}>{formatDate(ad.plannedOn)}</span> : null}
      </span>
      {ad.toCheck ? <Badge tone="blue">From AI, to check</Badge> : <StageBadge stage={ad.stage} />}
    </Link>
  );
}

/** Makes an ad and opens it. */
export function NewAdButton({ organisationId, campaignId = null, plannedOn = null, colour, day, channel = "instagram", variant = "primary", size = "normal" }: { organisationId: string; /** On a calendar day: a small +, naming the day. */ day?: string; campaignId?: string | null; plannedOn?: string | null; colour?: string; channel?: AdChannel; variant?: "primary" | "secondary"; size?: "normal" | "small" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function make() {
    setBusy(true);
    setError(null);
    try {
      const made = await api<{ ad: Ad }>("/api/marketing/ads", { method: "POST", body: { organisationId, name: "New ad", campaignId, plannedOn, colour, channel } });
      router.push(`/marketing/ads/${made.ad.id}`);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  return (
    <>
      {day ? <button type="button" className={styles.plus} disabled={busy} aria-label={`New ad on ${day}`} title="New ad" onClick={() => void make()}>+</button> : <Button variant={variant} size={size} disabled={busy} onClick={() => void make()}>{busy ? "Making…" : "New ad"}</Button>}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </>
  );
}
