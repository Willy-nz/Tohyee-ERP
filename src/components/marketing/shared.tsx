"use client";

import Link from "next/link";
import { CheckCheck, CircleCheck, CircleFadingPlus, Clapperboard, Clock, Eye, Film, GalleryHorizontalEnd, Image as Picture, Lightbulb, type LucideIcon, Mail, Megaphone, Music2, PencilLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type { CampaignStatus } from "@/lib/crm/campaigns";
import { formatDate, formatMoney } from "@/lib/format";
import type { Ad } from "@/lib/marketing/ads";
import type { MarketingCampaign } from "@/lib/marketing/campaigns";
import { PLAN_KIND_WORDS, PLAN_KINDS, type PlanItem, type PlanKind, type PlanMark } from "@/lib/marketing/plan";
import type { Post } from "@/lib/marketing/posts";
import { AD_CHANNEL_WORDS, AD_FORMAT_WORDS, AD_STAGE_WORDS, type AdChannel, type AdStage } from "@/lib/marketing/rules";
import type { PostFigures } from "@/lib/marketing/verdicts";
import { PurposeChooser, PurposeMarks, type Purpose } from "./purpose";
import own from "./content.module.css";
import styles from "./marketing.module.css";

export const STATUS_WORDS: Record<CampaignStatus, string> = { planned: "Planned", active: "Running", finished: "Finished" };
const STATUS_TONES = { planned: "blue", active: "green", finished: "neutral" } as const;
const STAGE_TONES = { idea: "neutral", draft: "amber", ready: "green" } as const;

export const StatusBadge = ({ status }: { status: CampaignStatus }) => <Badge tone={STATUS_TONES[status]}>{STATUS_WORDS[status]}</Badge>;
export const StageBadge = ({ stage }: { stage: AdStage }) => <Badge tone={STAGE_TONES[stage]}>{AD_STAGE_WORDS[stage]}</Badge>;

export const useCampaigns = (organisationId: string) => useApiData<{ campaigns: MarketingCampaign[] }>("/api/marketing/campaigns", { organisationId });
export const useAds = (organisationId: string) => useApiData<{ ads: Ad[] }>("/api/marketing/ads", { organisationId });
export const usePosts = (organisationId: string) => useApiData<{ posts: Post[] }>("/api/marketing/posts", { organisationId });

const KIND_ICONS: Record<PlanKind, LucideIcon> = { reel: Clapperboard, carousel: GalleryHorizontalEnd, photo: Picture, story: CircleFadingPlus, tiktok: Music2, email: Mail, ad: Megaphone };
const MARK_ICONS: Record<PlanMark, LucideIcon> = { idea: Lightbulb, drafted: PencilLine, ready: CircleCheck, scheduled: Clock, posted: CheckCheck, check: Eye };
const MARK_TONES = { idea: "neutral", drafted: "amber", ready: "green", scheduled: "blue", posted: "neutral", check: "blue" } as const;

/** What sort of thing it is, in its own colour with its own picture. `short` leaves the word to a screen reader and the pointer. */
export function KindBadge({ kind, short = false }: { kind: PlanKind; short?: boolean }) {
  const Icon = KIND_ICONS[kind];
  return (
    <span className={`${own.kind} ${own[kind]}`} title={short ? PLAN_KIND_WORDS[kind] : undefined}>
      <Icon size={14} aria-hidden="true" />
      <span className={short ? styles.said : undefined}>{PLAN_KIND_WORDS[kind]}</span>
    </span>
  );
}

/** How far along it is; `short` as for the kind. */
export function MarkBadge({ mark, word, short = false }: { mark: PlanMark; word: string; short?: boolean }) {
  const Icon = MARK_ICONS[mark];
  return short ? <span className={own.mark} title={word}><Icon size={14} aria-hidden="true" /><span className={styles.said}>{word}</span></span> : <Badge tone={MARK_TONES[mark]}>{word}</Badge>;
}

/** A post or an ad in a list. */
export function PlanCard({ organisationId, item }: { organisationId: string; item: PlanItem }) {
  if (item.ad) return <AdCard organisationId={organisationId} ad={item.ad} />;
  return (
    <Link href={item.href} className={`${styles.ad} ${own[item.kind]} ${styles.postCard}`}>
      <KindBadge kind={item.kind} />
      <span className={styles.adWords}>
        <strong>{item.title}</strong>
        {item.day ? <span className={styles.quiet}>{formatDate(item.day)}</span> : null}
      </span>
      <PurposeMarks post={item.post} />
      <MarkBadge mark={item.mark} word={item.mark === "check" ? "From AI, to check" : item.markWord} />
    </Link>
  );
}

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
export function NewAdButton({ organisationId, campaignId = null, plannedOn = null, colour, channel = "instagram", variant = "primary", size = "normal" }: { organisationId: string; campaignId?: string | null; plannedOn?: string | null; colour?: string; channel?: AdChannel; variant?: "primary" | "secondary"; size?: "normal" | "small" }) {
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
      <Button variant={variant} size={size} disabled={busy} onClick={() => void make()}>{busy ? "Making…" : "New ad"}</Button>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </>
  );
}

/** Asks what sort, then makes a post (or an ad) and opens it. With `day`, a small + on that calendar day. */
export function NewPostButton({ organisationId, plannedOn = null, day, campaignId = null, variant = "primary", size = "normal" }: { organisationId: string; plannedOn?: string | null; day?: string; campaignId?: string | null; variant?: "primary" | "secondary"; size?: "normal" | "small" }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  const [purpose, setPurpose] = useState<Purpose>({ job: "", socialProof: false, trial: false });
  const start = () => { setError(null); setPurpose({ job: "", socialProof: false, trial: false }); setOpen(true); };
  async function make(kind: PlanKind) {
    setBusy(true);
    setError(null);
    const name = `New ${PLAN_KIND_WORDS[kind].toLowerCase()}`;
    try {
      if (kind === "ad") router.push(`/marketing/ads/${(await api<{ ad: Ad }>("/api/marketing/ads", { method: "POST", body: { organisationId, name, campaignId, plannedOn } })).ad.id}`);
      else router.push(`/marketing/posts/${(await api<{ post: Post }>("/api/marketing/posts", { method: "POST", body: { organisationId, title: name, type: kind, campaignId, plannedOn, job: purpose.job || null, socialProof: purpose.socialProof, trial: purpose.trial } })).post.id}`);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  return (
    <>
      {day ? <button type="button" className={`${styles.plus} ${own.plus}`} aria-haspopup="dialog" aria-label={`New on ${day}`} title="New" onClick={start}>+</button> : <Button variant={variant} size={size} aria-haspopup="dialog" onClick={start}>New post</Button>}
      {open ? (
        <dialog ref={dialog} className={`${ui.confirmDialog} ${own.pick}`} aria-label={day ? `New on ${day}` : "New post"} onClose={() => setOpen(false)}>
          <div className={styles.between}><h2>{day ?? "New post"}</h2><Button size="small" variant="secondary" onClick={() => dialog.current?.close()}>Close</Button></div>
          <div className={own.purpose}><PurposeChooser value={purpose} canTrial disabled={busy} onChange={(change) => setPurpose({ ...purpose, ...change })} /></div>
          <div className={own.kinds}>
            {PLAN_KINDS.map((kind) => {
              const Icon = KIND_ICONS[kind];
              return <button key={kind} type="button" className={own[kind]} disabled={busy || (purpose.trial && kind !== "reel")} onClick={() => void make(kind)}><Icon size={22} aria-hidden="true" />{PLAN_KIND_WORDS[kind]}</button>;
            })}
          </div>
          {error ? <Notice tone="error">{error}</Notice> : null}
        </dialog>
      ) : null}
    </>
  );
}
