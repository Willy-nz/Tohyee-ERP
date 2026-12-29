"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Field, Notice, ui } from "@/components/ui";
import uiStyles from "@/components/ui.module.css";
import { useWorkspace } from "@/components/workspace";
import type { MarketingCampaign } from "@/lib/marketing/campaigns";
import { AD_CHANNEL_WORDS, AD_CHANNELS, type AdChannel } from "@/lib/marketing/rules";
import { useCampaigns } from "./shared";
import styles from "./marketing.module.css";

export const AI_JOBS = { ads: "Make ads", plan: "Plan a campaign and its ads", review: "Tell me what to change" } as const;
export type AiJob = keyof typeof AI_JOBS;
export type AiAsk = { organisation: string; job: AiJob; campaign: Pick<MarketingCampaign, "name"> | null; channel: AdChannel; count: string; idea: string };

/** What to ask the person's own AI: it reads the brand and the plan, and puts its work in Tohyee itself (MKT12). How to use each tool is in the tools. */
export function aiBrief({ organisation, job, campaign, channel, count, idea }: AiAsk): string {
  const many = count === "1" ? "one ad" : `${count} different ads`;
  const theirs = campaign ? ` for my marketing campaign "${campaign.name}"` : "";
  const start = `Use Tohyee, organisation "${organisation}". Start with get_marketing_overview, and follow my brand notes.`;
  const honest = "Don't make up prices, offers, reviews or anything about a product: ask me.";
  const what = {
    ads: `Make ${many} for ${AD_CHANNEL_WORDS[channel]}${theirs}. See what has worked for me before with get_marketing_results. Make a picture for each if you can. If you can't, ask me for a photo or use one I've left for you in Tohyee.`,
    plan: "Help me plan a new marketing campaign. Ask me what I want to sell, who to and what I can spend, a few questions at a time. Once I agree, put the campaign in Tohyee, then its ads as ideas, each with a day.",
    review: `Look at how my ads and posts are doing${theirs} with get_marketing_results. Tell me in a few short points what to do more of, what to change or stop, and what to boost. Don't change anything until I say so.`,
  }[job];
  return [start, what, idea.trim() ? `${job === "ads" ? "My idea" : "Also"}: ${idea.trim()}` : "", job === "review" ? "" : `Put it all in Tohyee so I can check it there. ${honest}`].filter(Boolean).join("\n\n");
}

/** "Make with AI": writes the words to give the person's own AI, in a window. */
export function AskAiButton({ organisationId, campaignId = "", size = "normal" }: { organisationId: string; campaignId?: string; size?: "normal" | "small" }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  return (
    <>
      <Button variant="secondary" size={size} aria-haspopup="dialog" onClick={() => setOpen(true)}>Make with AI</Button>
      {open ? (
        <dialog ref={dialog} className={`${uiStyles.confirmDialog} ${styles.ask}`} aria-label="Make with your AI" onClose={() => setOpen(false)}>
          <Ask organisationId={organisationId} first={campaignId} onClose={() => dialog.current?.close()} />
        </dialog>
      ) : null}
    </>
  );
}

function Ask({ organisationId, first, onClose }: { organisationId: string; first: string; onClose: () => void }) {
  const { current } = useWorkspace();
  const campaigns = (useCampaigns(organisationId).data?.campaigns ?? []).filter((campaign) => campaign.status !== "finished" || campaign.id === first);
  const [job, setJob] = useState<AiJob>("ads");
  const [campaignId, setCampaignId] = useState(first);
  const [channel, setChannel] = useState<AdChannel>("instagram");
  const [count, setCount] = useState("3");
  const [idea, setIdea] = useState("");
  const [copied, setCopied] = useState<boolean | null>(null);
  const brief = aiBrief({ organisation: current?.displayName ?? "", job, campaign: campaigns.find((campaign) => campaign.id === campaignId) ?? null, channel, count, idea });
  async function copy() {
    try {
      await navigator.clipboard.writeText(brief);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className={ui.stack}>
      <h2>Make with your AI</h2>
      <div className={styles.fields}>
        <Field label="What do you want?"><select value={job} onChange={(event) => { setCopied(null); setJob(event.target.value as AiJob); }}>{(Object.keys(AI_JOBS) as AiJob[]).map((name) => <option key={name} value={name}>{AI_JOBS[name]}</option>)}</select></Field>
        {job !== "plan" ? (
          <Field label="Campaign">
            <select value={campaignId} onChange={(event) => { setCopied(null); setCampaignId(event.target.value); }}>
              <option value="">{job === "review" ? "All of them" : "None"}</option>
              {campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
            </select>
          </Field>
        ) : null}
        {job === "ads" ? <Field label="Where they go"><select value={channel} onChange={(event) => { setCopied(null); setChannel(event.target.value as AdChannel); }}>{AD_CHANNELS.map((name) => <option key={name} value={name}>{AD_CHANNEL_WORDS[name]}</option>)}</select></Field> : null}
        {job === "ads" ? <Field label="How many"><select value={count} onChange={(event) => { setCopied(null); setCount(event.target.value); }}>{["1", "2", "3", "5"].map((many) => <option key={many}>{many}</option>)}</select></Field> : null}
      </div>
      <Field label={job === "ads" ? "Your idea" : "Anything to add?"}><textarea rows={2} value={idea} onChange={(event) => { setCopied(null); setIdea(event.target.value); }} placeholder={job === "ads" ? "Leave empty to let it come up with some" : ""} /></Field>
      <details><summary>What your AI will be asked</summary><pre className={styles.brief}>{brief}</pre></details>
      {copied ? <Notice tone="success">Copied. Paste it into your AI, such as Claude on your computer.{job === "review" ? "" : " What it makes shows up here for you to check."}</Notice> : null}
      {copied === false ? <Notice tone="error">It couldn&apos;t be copied. Open &quot;What your AI will be asked&quot; and copy the words yourself.</Notice> : null}
      <div className={ui.actions}>
        <Button onClick={() => void copy()}>Copy for your AI</Button>
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Link href="/operations/ai">How to connect an AI</Link>
      </div>
    </div>
  );
}
