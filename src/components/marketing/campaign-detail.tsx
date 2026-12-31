"use client";

import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { useModules } from "@/components/modules";
import { Button, Card, Notice, PageHeader, Stat, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { Ad } from "@/lib/marketing/ads";
import type { MarketingCampaign, PaidLink } from "@/lib/marketing/campaigns";
import type { CampaignSpend } from "@/lib/marketing/figures";
import { planItems } from "@/lib/marketing/plan";
import type { Post } from "@/lib/marketing/posts";
import { PAID_SOURCE_WORDS } from "@/lib/marketing/rules";
import { cmp, dec, sub, toFixedString } from "@/lib/money/decimal";
import { AskAiButton } from "./ai-brief";
import { CampaignForm } from "./campaign-form";
import { AdCard, datesWords, moneyIn, NewAdButton, NewPostButton, PlanCard, StatusBadge, whole } from "./shared";
import styles from "./marketing.module.css";

type Detail = { campaign: MarketingCampaign; ads: Ad[]; baseCurrency: string; analyticsOn: boolean; spend: CampaignSpend };

export function CampaignDetail({ organisationId, campaignId }: { organisationId: string; campaignId: string }) {
  const { can } = useWorkspace();
  const modules = useModules(organisationId);
  const loaded = useApiData<Detail>(`/api/marketing/campaigns/${campaignId}`, { organisationId });
  const posts = useApiData<{ posts: Post[] }>("/api/marketing/posts", { organisationId, campaignId });
  const [editing, setEditing] = useState(false);
  if (loaded.error) return <Notice tone="error">{loaded.error}</Notice>;
  if (!loaded.data) return <p role="status">Loading…</p>;
  const { campaign, ads } = loaded.data;
  const edit = can("bookkeeper");
  const plan: Array<[string, string | null]> = [["What it should achieve", campaign.goal], ["Who it's for", campaign.audience], ["What it says", campaign.message], ["Notes", campaign.description]];
  return (
    <>
      <PageHeader title={campaign.name} actions={edit && !editing ? <Button variant="secondary" onClick={() => setEditing(true)}>Change plan</Button> : null} />
      <Card title={editing ? "Plan" : undefined}>
        {editing ? (
          <CampaignForm organisationId={organisationId} campaign={campaign} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); loaded.reload(); }} />
        ) : (
          <div className={ui.stack}>
            <div className={styles.inline}><StatusBadge status={campaign.status} /><span>{datesWords(campaign.startDate, campaign.endDate)}</span></div>
            <dl className={styles.plan}>
              {plan.filter(([, words]) => words).map(([label, words]) => <div key={label}><dt>{label}</dt><dd>{words}</dd></div>)}
            </dl>
            {modules?.crm ? <Link href={`/crm/campaigns/${campaign.id}`}>Leads and deals in the CRM</Link> : null}
          </div>
        )}
      </Card>
      <Spend key={JSON.stringify(campaign.paid)} organisationId={organisationId} detail={loaded.data} canEdit={edit} onChanged={loaded.reload} />
      <Card title="Posts" actions={edit ? <NewPostButton organisationId={organisationId} campaignId={campaign.id} plannedOn={campaign.startDate} size="small" /> : null}>
        {posts.error ? <Notice tone="error">{posts.error}</Notice> : null}
        {posts.data && posts.data.posts.length === 0 ? <p className={ui.muted}>No posts yet.</p> : null}
        <div className={styles.cards}>{planItems(posts.data?.posts ?? [], []).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}</div>
      </Card>
      <Card title="Ads" actions={edit ? <><AskAiButton organisationId={organisationId} campaignId={campaign.id} size="small" /><NewAdButton organisationId={organisationId} campaignId={campaign.id} plannedOn={campaign.startDate} colour={ads[0]?.colour} size="small" /></> : null}>
        {ads.length === 0 ? <p className={ui.muted}>No ads yet.</p> : null}
        <div className={styles.cards}>{ads.map((ad) => <AdCard key={ad.id} organisationId={organisationId} ad={ad} showCampaign={false} />)}</div>
      </Card>
    </>
  );
}

const keyOf = (link: PaidLink) => `${link.source}:${link.id}`;

function Spend({ organisationId, detail, canEdit, onChanged }: { organisationId: string; detail: Detail; canEdit: boolean; onChanged: () => void }) {
  const { campaign, spend, baseCurrency } = detail;
  const [choosing, setChoosing] = useState(false);
  const [ticked, setTicked] = useState(() => new Set(campaign.paid.map(keyOf)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = spend.totals.length === 1 && spend.totals[0].currency === baseCurrency ? spend.totals[0] : null;
  const left = campaign.budget && total ? sub(dec(campaign.budget), dec(total.spend)) : null;
  const over = left !== null && cmp(left, dec("0")) < 0;
  // One row for each paid campaign, whatever currencies it has been charged in.
  const choices = [...new Map(spend.choices.map((choice) => [keyOf(choice), choice])).values()].sort((a, b) => b.to.localeCompare(a.to));
  async function save() {
    setBusy(true);
    setError(null);
    try {
      const known = [...choices, ...campaign.paid].map(({ source, id }) => ({ source, id }));
      const paid = [...new Map(known.map((link) => [keyOf(link), link])).values()].filter((link) => ticked.has(keyOf(link)));
      await api(`/api/marketing/campaigns/${campaign.id}`, { method: "PATCH", body: { organisationId, paid } });
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  const latest = spend.choices.filter((choice) => campaign.paid.some((link) => keyOf(link) === keyOf(choice))).reduce((last, choice) => (choice.to > last ? choice.to : last), "");
  return (
    <Card title="Cost and views" actions={canEdit && choices.length && !choosing ? <Button variant="secondary" size="small" onClick={() => setChoosing(true)}>{campaign.paid.length ? "Change paid campaigns" : "Choose paid campaigns"}</Button> : null}>
      <div className={styles.stats}>
        <Stat label="Budget" value={campaign.budget ? moneyIn(campaign.budget, baseCurrency) : "Not set"} />
        {spend.totals.map((entry) => <Stat key={`spend-${entry.currency}`} label="Spent so far" value={moneyIn(entry.spend, entry.currency)} />)}
        {left ? <Stat label={over ? "Over budget" : "Left"} value={moneyIn(toFixedString(over ? sub(dec("0"), left) : left, 2), baseCurrency)} /> : null}
        {spend.totals.length ? <Stat label="Times shown" value={whole(spend.totals.reduce((sum, entry) => sum + entry.views, 0))} /> : null}
        {spend.totals.length ? <Stat label="Clicks" value={whole(spend.totals.reduce((sum, entry) => sum + entry.clicks, 0))} /> : null}
      </div>
      {latest ? <p className={ui.muted}>Figures up to {formatDate(latest)}. The last few days can still change.</p> : null}
      {!detail.analyticsOn ? <p className={ui.muted}>Turn on Analytics to bring in what ads cost.</p> : choices.length === 0 ? <p className={ui.muted}>No paid campaigns loaded yet. Connect Meta, Google Ads or TikTok in <Link href="/analytics/sources">Analytics › Data sources</Link>.</p> : null}
      {choosing ? (
        <fieldset className={styles.choices}>
          <legend>Which paid campaigns are part of this?</legend>
          {choices.map((choice) => (
            <label key={keyOf(choice)}>
              <input
                type="checkbox"
                checked={ticked.has(keyOf(choice))}
                onChange={(event) => {
                  const next = new Set(ticked);
                  if (event.target.checked) next.add(keyOf(choice));
                  else next.delete(keyOf(choice));
                  setTicked(next);
                }}
              />{" "}
              {choice.name} <span className={styles.quiet}>{PAID_SOURCE_WORDS[choice.source]}, {formatDate(choice.from)} to {formatDate(choice.to)}</span>
            </label>
          ))}
          <div className={ui.actions}>
            <Button size="small" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</Button>
            <Button size="small" variant="secondary" disabled={busy} onClick={() => { setChoosing(false); setTicked(new Set(campaign.paid.map(keyOf))); }}>Cancel</Button>
          </div>
        </fieldset>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </Card>
  );
}
