"use client";

import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Card, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { todayInBrowser } from "@/lib/format";
import type { MarketingFigures } from "@/lib/marketing/figures";
import type { GoalsPage } from "@/lib/marketing/goals";
import type { MyHours } from "@/lib/marketing/hours";
import type { MarketingMoney } from "@/lib/marketing/money";
import { nextPlan } from "@/lib/marketing/next";
import { type PlanItem, planItems } from "@/lib/marketing/plan";
import { datesWords, NewPostButton, PlanCard, StatusBadge, useAds, useCampaigns, usePosts } from "./shared";
import { VERDICT_WORDS } from "@/lib/marketing/verdicts";
import { AskAiButton } from "./ai-brief";
import { BoostList } from "./working";
import { ViewTotals } from "./views";
import { WorkClock } from "./hub-clock";
import { GoalCards } from "./hub-goals";
import { NextThree } from "./hub-next";
import { ReplyCard } from "./hub-replies";
import { SalesCard } from "./hub-sales";
import { LibraryCard } from "./library-shared";
import { ReviewsCheck } from "./reviews-check";
import { ReadyToShare } from "./reviews-ready";
import { WeekBalance } from "./week-balance";
import hub from "./hub.module.css";
import styles from "./marketing.module.css";

/** "Morning, Sam." */
function greeting(name: string): string {
  const hour = new Date().getHours();
  const first = name.trim().split(/\s+/)[0];
  return `${hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening"}${first ? `, ${first}` : ""}.`;
}

export function MarketingHome({ organisationId }: { organisationId: string }) {
  const { can, user } = useWorkspace();
  /** The to-do list shown in full, by its name. */
  const [shownAll, setShownAll] = useState<string | null>(null);
  const campaigns = useCampaigns(organisationId);
  const posts = usePosts(organisationId);
  const ads = useAds(organisationId);
  const figures = useApiData<{ figures: MarketingFigures }>("/api/marketing/views", { organisationId, days: 28 });
  const suggested = useApiData<{ postIds: string[] }>("/api/marketing/posts/suggested", { organisationId });
  const goals = useApiData<GoalsPage>("/api/marketing/goals", { organisationId });
  const hoursLoad = useApiData<{ hours: MyHours }>("/api/marketing/hours", { organisationId });
  const moneyLoad = useApiData<{ money: MarketingMoney }>("/api/marketing/money", { organisationId });
  // What the last change answered, in place of what was first loaded.
  const [clock, setClock] = useState<MyHours | null>(null);
  const [changedMoney, setChangedMoney] = useState<MarketingMoney | null>(null);
  const hours = clock ?? hoursLoad.data?.hours ?? null;
  const money = changedMoney ?? moneyLoad.data?.money ?? null;
  const problem = campaigns.error ?? posts.error ?? ads.error;
  const now = (campaigns.data?.campaigns ?? []).filter((campaign) => campaign.status !== "finished");
  const all = planItems(posts.data?.posts ?? [], ads.data?.ads ?? []);
  const next = nextPlan(all, todayInBrowser());
  const up = new Set(suggested.data?.postIds ?? []);
  const gone = all.filter((item) => item.post && up.has(item.post.id));
  const jobs: Array<[string, PlanItem[], boolean]> = [
    ["Has this gone up?", gone, true],
    ["Put up today", next.putUp.filter((item) => !gone.includes(item)), false],
    ["Check what your AI made", next.check, false],
    ["Finish: its day is close or gone", next.finish, true],
  ];
  const todoCount = jobs.reduce((sum, [, list]) => sum + list.length, 0);
  const doing = todoCount > 0;
  const loaded = posts.data !== null && ads.data !== null;
  const starting = campaigns.data && loaded && campaigns.data.campaigns.length === 0 && all.length === 0;
  return (
    <>
      <header className={hub.band}>
        <div>
          <h1>{greeting(user.displayName)}</h1>
          <p>
            {new Date().toLocaleDateString("en-NZ", { weekday: "long", day: "numeric", month: "long" })}
            {loaded ? <> · {doing ? <a href="#to-do">{todoCount} to do</a> : "Nothing due"}{next.coming.length ? <> · <Link href="/marketing/calendar">{next.coming.length} coming up</Link></> : null}</> : null}
          </p>
        </div>
        {can("bookkeeper") ? <div className={hub.bandActions}><AskAiButton organisationId={organisationId} /><NewPostButton organisationId={organisationId} /></div> : null}
      </header>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      {goals.error ? <Notice tone="error">{goals.error}</Notice> : goals.data ? <NextThree organisationId={organisationId} page={goals.data} hours={hours} onChanged={goals.reload} onHours={setClock} /> : <p role="status">Loading…</p>}
      <div className={hub.pair}>
        {hoursLoad.error ? <Notice tone="error">{hoursLoad.error}</Notice> : hours ? <WorkClock organisationId={organisationId} hours={hours} onHours={setClock} /> : null}
        <ReplyCard organisationId={organisationId} />
      </div>
      {goals.data ? <GoalCards page={goals.data} /> : null}
      {money ? <SalesCard organisationId={organisationId} money={money} onMoney={setChangedMoney} /> : moneyLoad.error ? <Notice tone="error">{moneyLoad.error}</Notice> : null}
      <WeekBalance organisationId={organisationId} />
      <div className={hub.pair}>
        <ReviewsCheck organisationId={organisationId} />
        <LibraryCard organisationId={organisationId} />
      </div>
      <ReadyToShare organisationId={organisationId} most={3} />
      {starting && can("bookkeeper") ? (
        <Card title="Getting started">
          <ol className={styles.steps}>
            <li><Link href="/marketing/brand">Say how your brand sounds</Link>, so posts and ads sound like you.</li>
            <li><Link href="/marketing/campaigns">Plan a campaign</Link>: who it&apos;s for, what it says and the dates.</li>
            <li>Put posts and ads on the <Link href="/marketing/calendar">calendar</Link>, yourself or with your AI.</li>
            {figures.data?.figures.views.length ? null : <li><Link href="/analytics/sources">Connect Facebook, Instagram or Google</Link> to see what&apos;s working.</li>}
          </ol>
        </Card>
      ) : null}
      {doing ? (
        <div id="to-do" className={styles.todo}>
          <Card title="To do">
            <div className={styles.columns}>
              {jobs.filter(([, list]) => list.length).map(([title, list, warn]) => (
                <section key={title} aria-label={title}>
                  <h3 className={styles.job}>
                    <span className={styles.jobTitle}>
                      <span className={`${styles.jobDot} ${warn ? styles.jobDotWarn : ""}`} aria-hidden="true" />
                      {title}
                      <span className={styles.jobCount}>{list.length}</span>
                    </span>
                    {list.length > 4 ? <button type="button" className={styles.jobMore} aria-expanded={shownAll === title} onClick={() => setShownAll(shownAll === title ? null : title)}>{shownAll === title ? "Show fewer" : "Show all"}</button> : null}
                  </h3>
                  {(shownAll === title ? list : list.slice(0, 4)).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
                </section>
              ))}
            </div>
          </Card>
        </div>
      ) : null}
      {now.length || next.coming.length || next.loose.length ? (
        <div className={styles.columns}>
          {next.coming.length || next.loose.length ? (
            <Card title="Coming up" href="/marketing/calendar">
              {next.coming.slice(0, 5).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
              {next.loose.length ? <h3 className={styles.small}>Still being made, no day yet</h3> : null}
              {next.loose.slice(0, 5).map((item) => <PlanCard key={item.key} organisationId={organisationId} item={item} />)}
            </Card>
          ) : null}
          {now.length ? (
            <Card title="Campaigns" href="/marketing/campaigns">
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
          ) : null}
        </div>
      ) : null}
      {figures.error || figures.data?.figures.views.length ? (
        <Card title="Views, last 28 days" href="/marketing/views">
          {figures.error ? <Notice tone="error">{figures.error}</Notice> : <ViewTotals figures={figures.data!.figures} />}
        </Card>
      ) : null}
      {figures.data && (figures.data.figures.boost.length || figures.data.figures.ads.some((ad) => ad.verdict === "well" || ad.verdict === "costly")) ? (
        <Card title="What's working" href="/marketing/working">
          {figures.data.figures.boost.length ? <><h3 className={styles.small}>Worth boosting</h3><BoostList posts={figures.data.figures.boost} /></> : null}
          {(["well", "costly"] as const).map((verdict) => {
            const names = figures.data!.figures.ads.filter((ad) => ad.verdict === verdict).slice(0, 3).map((ad) => ad.name);
            return names.length ? <p key={verdict}><strong>{VERDICT_WORDS[verdict]}:</strong> {names.join(", ")}</p> : null;
          })}
        </Card>
      ) : null}
    </>
  );
}
