"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, Field, Notice, ui } from "@/components/ui";
import type { MarketingCampaign } from "@/lib/marketing/campaigns";
import { AD_CHANNEL_WORDS, AD_CHANNELS, type AdChannel } from "@/lib/marketing/rules";
import styles from "./marketing.module.css";

/** What to ask the person's own AI: it reads the plan and puts the ads in Tohyee itself (MKT12). */
export function aiBrief(organisation: string, campaign: Pick<MarketingCampaign, "name"> | null, channel: AdChannel, count: string, idea: string): string {
  const many = count === "1" ? "one ad" : `${count} different ads`;
  return [
    `Use Tohyee, organisation "${organisation}". Make ${many} for ${AD_CHANNEL_WORDS[channel]}${campaign ? ` for my marketing campaign "${campaign.name}"` : ""}.`,
    `${campaign ? "Read the campaign's plan, then look" : "Look"} at get_marketing_results to see what has worked for me before.`,
    idea.trim() ? `My idea: ${idea.trim()}` : "",
    "Make a picture for each if you can. If you can't, ask me for a photo or use one I've left for you in Tohyee.",
    "Put each one in Tohyee with create_marketing_ad and set_marketing_ad_picture, so I can check them there. Don't make up prices, offers, reviews or anything about the product: ask me.",
  ].filter(Boolean).join("\n\n");
}

export function MakeWithAi({ organisation, campaigns, onClose }: { organisation: string; campaigns: MarketingCampaign[]; onClose: () => void }) {
  const [campaignId, setCampaignId] = useState("");
  const [channel, setChannel] = useState<AdChannel>("instagram");
  const [count, setCount] = useState("3");
  const [idea, setIdea] = useState("");
  const [copied, setCopied] = useState<boolean | null>(null);
  const brief = aiBrief(organisation, campaigns.find((campaign) => campaign.id === campaignId) ?? null, channel, count, idea);
  async function copy() {
    try {
      await navigator.clipboard.writeText(brief);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Card title="Make ads with your AI" actions={<Button variant="secondary" size="small" onClick={onClose}>Close</Button>}>
      <div className={ui.stack}>
        <div className={styles.fields}>
          <Field label="Campaign">
            <select value={campaignId} onChange={(event) => setCampaignId(event.target.value)}>
              <option value="">None</option>
              {campaigns.filter((campaign) => campaign.status !== "finished").map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
            </select>
          </Field>
          <Field label="Where they go"><select value={channel} onChange={(event) => setChannel(event.target.value as AdChannel)}>{AD_CHANNELS.map((name) => <option key={name} value={name}>{AD_CHANNEL_WORDS[name]}</option>)}</select></Field>
          <Field label="How many"><select value={count} onChange={(event) => setCount(event.target.value)}>{["1", "2", "3", "5"].map((many) => <option key={many}>{many}</option>)}</select></Field>
        </div>
        <Field label="Your idea"><textarea rows={2} value={idea} onChange={(event) => setIdea(event.target.value)} placeholder="Leave empty to let it come up with some" /></Field>
        <pre className={styles.brief}>{brief}</pre>
        {copied ? <Notice tone="success">Copied. Paste it into your AI, such as Claude on your computer. Its ads show up here, marked to check.</Notice> : null}
        {copied === false ? <Notice tone="error">It couldn&apos;t be copied. Select the words above and copy them yourself.</Notice> : null}
        <div className={ui.actions}>
          <Button onClick={() => void copy()}>Copy for your AI</Button>
          <Link href="/operations/ai">Connect an AI first</Link>
        </div>
      </div>
    </Card>
  );
}
