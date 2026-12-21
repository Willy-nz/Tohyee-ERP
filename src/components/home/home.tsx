"use client";

import { BusinessIcon, type BusinessMark } from "../business-icon";
import { useGreeting } from "@/components/use-greeting";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { Chart } from "@/components/analytics/chart";
import { PinnedAnalyticsTile } from "@/components/analytics/pinned-tile";
import { Money } from "@/components/books";
import { useApiData } from "@/components/hooks";
import { formatAmounts } from "@/components/crm-home";
import { useModules } from "@/components/modules";
import { DashboardGreeting, DashboardTileSlots, PageDashboardFrame, StartingCardsNote, useDashboardPreferences } from "@/components/page-dashboard";
import { useWorkspace } from "@/components/workspace";
import { Notice, ui } from "@/components/ui";
import type { UsageAccount } from "@/lib/bank/mixed-use";
import { currencyMinorUnits } from "@/lib/money/currency";
import type { BankAccount } from "@/lib/bank/accounts";
import { addDays, monthLabel } from "@/lib/financial-year";
import { abs, dec, isZero, sub, toFixedString } from "@/lib/money/decimal";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { parseAnalyticsTileReference } from "@/lib/dashboard/analytics-tile-reference";
import { defaultsNote } from "@/lib/dashboard/defaults";
import { jobsAtAGlance } from "@/lib/dashboard/home-cards";
import { dashboardPage, defaultDashboardTileIds } from "@/lib/dashboard/pages";
import type { SalesHome } from "@/lib/crm/sales-home";
import type { JobSummary, ServiceReminder } from "@/lib/projects/jobs";
import type { Dashboard } from "@/lib/analytics/dashboards";
import type { AmountsDue, HomeSummary } from "@/lib/reports/home";
import { GST_BASIS_LABELS } from "@/lib/tax/categories";
import styles from "./home.module.css";

const HOME_PAGE = dashboardPage("home")!;
const HOME_TILES = HOME_PAGE.cards;
const HOME_DEFAULT_TILE_IDS = defaultDashboardTileIds(HOME_PAGE);

type HomeTileId = (typeof HOME_TILES)[number]["id"];

/** Home's figures, loaded after the page. */
export function useHomeSummary(organisationId: string) {
  return useApiData<HomeSummary>("/api/home", { organisationId });
}

/** A heading between Home's groups of cards. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className={styles.sectionTitle}>{children}</h2>;
}

function TileIcon({ name }: { name: BusinessMark }) {
  return (
    <span className={styles.tileIconBadge} aria-hidden="true">
      <BusinessIcon name={name} size={24} />
    </span>
  );
}

function CashInBankTile({ summary }: { summary: HomeSummary }) {
  return (
    <section className={`${styles.tile} ${styles.mainStat}`} aria-label="Cash in bank">
      <div className={styles.tileTitle}>
        <Link href="/operations/bank-accounts">Cash in bank</Link><TileIcon name="banking" />
      </div>
      <div className={styles.figure}>
        <Money value={summary.cashInBank} />
      </div>
      <div className={ui.muted}>Current ledger balances · excludes credit cards</div>
    </section>
  );
}

export function AmountsDueTile({
  title,
  due,
  footer,
  note,
  href,
}: {
  title: string;
  due: AmountsDue;
  footer?: string;
  note?: ReactNode;
  href: string;
}) {
  return (
    <section className={styles.tile} aria-label={title}>
      <div className={styles.tileTitle}>
        <Link href={href}>{title}</Link><TileIcon name={href.endsWith("=aged") ? "sales" : "receipt"} />
      </div>
      {note !== undefined ? (
        <>
          <div className={styles.figure}><Money value={due.total} /></div>
          <div className={ui.muted}>{note}</div>
        </>
      ) : (
        <div className={styles.pair}>
          <div><Money value={due.total} /><small>{due.count} awaiting payment</small></div>
          <div className={due.overdueCount > 0 ? styles.overdueMetric : undefined}><Money value={due.overdueTotal} /><small>{due.overdueCount} overdue</small></div>
        </div>
      )}
      {footer ? <small className={ui.muted}>{footer}</small> : null}
    </section>
  );
}

export function NextGstTile({ summary }: { summary: HomeSummary }) {
  const gst = summary.nextGstReturn;
  return (
    <section className={styles.tile} aria-label="GST position">
      <div className={styles.tileTitle}>
        <Link href="/operations/gst-return">GST position</Link><TileIcon name="tax" />
        {gst.status === "ready" ? <span className={styles.kind}>{GST_BASIS_LABELS[gst.basis]}</span> : null}
      </div>
      {gst.status !== "ready" ? (
        <>
          <div className={styles.unavailable}>{gst.status === "none_filed" ? "No return filed yet" : "Position unavailable"}</div>
          <p className={ui.muted}>{gst.status === "none_filed" ? "The next period is worked out from the last filed GST return." : gst.message}</p>
        </>
      ) : (
        <>
          <div className={styles.figure}>
            <Money value={gst.box15.replace(/^-/, "")} />
          </div>
          <div className={ui.muted}>
            Estimate · {/^-?0(\.0+)?$/.test(gst.box15) ? "Nothing to pay so far" : gst.box15.startsWith("-") ? "Refundable" : "Payable"}
            <br />{formatDate(gst.periodStart)} – {formatDate(gst.periodEnd)}
          </div>
        </>
      )}
    </section>
  );
}

function HomeTile({ tile, summary }: { tile: HomeTileId; summary: HomeSummary }) {
  if (tile === "cash_in_bank") return <CashInBankTile summary={summary} />;
  if (tile === "owed_to_you") {
    return (
      <AmountsDueTile
        title="Invoices owed to you"
        due={summary.owedToYou}
        href="/operations/reports?report=aged"
      />
    );
  }
  if (tile === "bills_to_pay") {
    const week = summary.billsDueThisWeek > 0 ? `${summary.billsDueThisWeek} due this week` : "None due this week";
    return (
      <AmountsDueTile
        title="Bills to pay"
        due={summary.billsToPay}
        footer={week}
        href="/operations/reports?report=payables"
      />
    );
  }
  return <NextGstTile summary={summary} />;
}

/** Jobs: open jobs and what's coming up, from Projects' jobs (JV1, JV8). */
function JobsTile({ organisationId, today }: { organisationId: string; today: string }) {
  const jobs = useApiData<{ jobs: JobSummary[]; reminders: ServiceReminder[] }>("/api/jobs", { organisationId });
  const glance = jobs.data ? jobsAtAGlance(jobs.data.jobs, jobs.data.reminders.length, today) : null;
  return (
    <section className={styles.tile} aria-label="Jobs">
      <div className={styles.tileTitle}>
        <Link href="/operations/jobs">Jobs</Link><TileIcon name="jobs" />
      </div>
      {jobs.error ? <p className={ui.muted}>{jobs.error}</p> : !glance ? <p role="status" className={ui.muted}>Loading…</p> : (
        <>
          <div className={styles.figure}>{glance.open}</div>
          <div className={ui.muted}>
            Open · <Link href="/operations/jobs/calendar">{glance.visitSoon} with a visit this week</Link>
            {glance.noVisit ? <>, {glance.noVisit} with none booked</> : null}
            {glance.servicesDue ? <><br /><Link href="/operations/jobs">{glance.servicesDue} {glance.servicesDue === 1 ? "service" : "services"} due</Link></> : null}
          </div>
        </>
      )}
    </section>
  );
}

/** Sales pipeline: open opportunities and this quarter's win rate, from the CRM Home's figures. */
function SalesPipelineTile({ organisationId }: { organisationId: string }) {
  const sales = useApiData<SalesHome>("/api/crm/sales-home", { organisationId });
  const quarter = sales.data?.conversion.at(-1) ?? null;
  return (
    <section className={styles.tile} aria-label="Sales pipeline">
      <div className={styles.tileTitle}>
        <Link href="/crm/pipeline">Sales pipeline</Link><TileIcon name="pipeline" />
      </div>
      {sales.error ? <p className={ui.muted}>{sales.error}</p> : !sales.data ? <p role="status" className={ui.muted}>Loading…</p> : (
        <>
          <div className={styles.figure}>{formatAmounts(sales.data.pipeline.totals, sales.data.baseCurrency)}</div>
          <div className={ui.muted}>
            {sales.data.pipeline.count} open {sales.data.pipeline.count === 1 ? "opportunity" : "opportunities"}
            {quarter?.winRate ? <> · <Link href="/crm/dashboard">{quarter.winRate}% won this quarter</Link></> : null}
          </div>
        </>
      )}
    </section>
  );
}

export function NeedsAttention({ summary }: { summary: HomeSummary }) {
  const [showAll, setShowAll] = useState(false);
  const plural = (count: number, one: string, many: string) => (count === 1 ? one : many.replace("#", String(count)));
  const items = [
    { count: summary.owedToYou.overdueCount, text: `${summary.owedToYou.overdueCount} overdue ${summary.owedToYou.overdueCount === 1 ? "invoice" : "invoices"}`, action: "Review invoices", href: "/operations/reports?report=aged" },
    { count: summary.billsToPay.overdueCount, text: `${summary.billsToPay.overdueCount} overdue ${summary.billsToPay.overdueCount === 1 ? "bill" : "bills"}`, action: "Review overdue bills", href: "/operations/reports?report=payables" },
    { count: summary.toDo.feedsToReconnect, text: plural(summary.toDo.feedsToReconnect, "A bank feed needs reconnecting", "# bank feeds need reconnecting"), action: "Reconnect", href: "/operations/bank-accounts" },
    { count: summary.toDo.paydayFilingsDue, text: plural(summary.toDo.paydayFilingsDue, "A payday filing is due this week", "# payday filings are due this week"), action: "File", href: "/operations/payroll/pay-runs" },
    { count: summary.toDo.accountsToReconcile, text: plural(summary.toDo.accountsToReconcile, "1 bank line to reconcile", "# bank lines to reconcile"), action: "Reconcile", href: "/operations/bank-accounts" },
    { count: summary.billsDueThisWeek, text: `${summary.billsDueThisWeek} ${summary.billsDueThisWeek === 1 ? "bill" : "bills"} due ${formatDate(summary.today)} – ${formatDate(addDays(summary.today, 6))}`, action: "Review bills", href: "/operations/reports?report=payables" },
    { count: summary.toDo.draftsToApprove, text: plural(summary.toDo.draftsToApprove, "1 draft to approve", "# drafts to approve"), action: "Review", href: "/operations/invoices" },
  ].filter((item) => item.count > 0);
  return (
    <section className={`${styles.tile} ${items.length > 0 ? styles.attentionTile : ""}`}>
      <div className={styles.tileTitle}>
        <h2>Needs attention</h2>
        {items.length > 0 ? <span className={styles.attentionCount}>{items.length}</span> : null}
      </div>
      {items.length === 0 ? (
        <p className={styles.quiet}>You&apos;re up to date.</p>
      ) : (
        <div className={styles.rows}>
          {(showAll ? items : items.slice(0, 5)).map((item) => (
            <div key={item.action} className={styles.row}>
              <span className={styles.attentionText}>{item.text}</span>
              <Link className={styles.attentionAction} href={item.href}>{item.action}</Link>
            </div>
          ))}
        </div>
      )}
      {items.length > 5 ? <button type="button" aria-expanded={showAll} className={ui.linkButton} onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : "View all"}</button> : null}
    </section>
  );
}

function RecentActivity({ summary }: { summary: HomeSummary }) {
  return (
    <section className={`${styles.tile} ${styles.activity}`}>
      <div className={styles.tileTitle}>
        <h2>Recent activity</h2>
        <Link href="/operations/ledger-journals">All journals</Link>
      </div>
      <div className={styles.rows}>
        {summary.recentActivity.length === 0 ? <p className={ui.muted}>No recent activity.</p> : null}
        {summary.recentActivity.map((item) => (
          <div key={item.journalId} className={styles.row}>
            <span>
              <Link href="/operations/ledger-journals">{item.description}</Link>
              <small className={styles.activityMeta}>{item.reference} · Posted {formatDate(item.postingDate)}</small>
            </span>
            <span>
              <Money value={item.amount} />
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** How many bank accounts Home shows; the rest are a click away under Banking. */
export const HOME_BANK_ACCOUNT_LIMIT = 5;

/** The bank feed Banking shows for an account (the same precedence when more than one is set up). */
function feedOf(account: BankAccount) {
  return account.feed.active ? account.feed : account.simplefin ?? account.stripe ?? account.paypal ?? account.wise ?? null;
}

/**
 * The active accounts Home shows: those whose feed failed first, then the rest
 * in Banking's order, up to HOME_BANK_ACCOUNT_LIMIT. An organisation can have
 * a hundred accounts, so Home doesn't list them all.
 */
export function bankAccountsForHome(accounts: BankAccount[]): { shown: BankAccount[]; total: number } {
  const active = accounts.filter((account) => account.isActive);
  const failed = (account: BankAccount) => (feedOf(account)?.lastSyncStatus === "failed" ? 0 : 1);
  const ordered = active.map((account, index) => ({ account, index })).sort((a, b) => failed(a.account) - failed(b.account) || a.index - b.index);
  return { shown: ordered.slice(0, HOME_BANK_ACCOUNT_LIMIT).map((entry) => entry.account), total: active.length };
}

/** Bank health uses the same source as Banking; a failed feed never changes a balance. */
export function BankHealth({ organisationId, currency }: { organisationId: string; currency: string }) {
  const banks = useApiData<{ bankAccounts: BankAccount[] }>("/api/bank-accounts", { organisationId });
  const usage = useApiData<{ accounts: UsageAccount[] }>("/api/bank-accounts/usage", { organisationId });
  const list = banks.data ? bankAccountsForHome(banks.data.bankAccounts) : null;
  return (
    <section className={styles.accounts} aria-label="Bank accounts">
      <div className={styles.accountHeading}><h2>Bank accounts</h2><Link href="/operations/bank-accounts">View all</Link></div>
      {banks.error ? <Notice tone="error">{banks.error}</Notice> : !list ? <p role="status">Loading bank accounts…</p> : list.total === 0 ? <p className={ui.muted}>No bank accounts yet.</p> : (
        <div className={styles.accountsGrid}>
          {list.shown.map(account => {
            const href = `/operations/bank-accounts/${account.id}`;
            const details = usage.data?.accounts.find(entry => entry.accountId === account.id);
            const failed = feedOf(account)?.lastSyncStatus === "failed";
            const heading = (
              <div className={styles.accountName}>
                <span className={styles.accountIconBadge} aria-hidden="true">
                  <BusinessIcon name={account.accountType === "credit_card" ? "card" : "banking"} size={22} />
                </span>
                <Link href={href}>{account.name}</Link>
                <small>{account.statementCurrency || currency}</small>
              </div>
            );
            // Until usage is known, never compare a personal statement to the business ledger.
            if (details?.usage !== "business") {
              return (
                <article key={account.id} className={styles.accountCard}>
                  {heading}
                  <p className={ui.muted}>{details?.usageLabel ?? (usage.error || usage.data ? "Account details unavailable" : "Loading account…")}</p>
                  {failed ? <p className={styles.bad}>Bank feed needs reconnecting</p> : null}
                  <div className={styles.bankActions}>
                    <Link className={details?.toReview ? styles.reconcile : styles.review} href={href}>
                      {details?.toReview ? `Review ${details.toReview} ${details.toReview === 1 ? "item" : "items"}` : "View account"}
                    </Link>
                  </div>
                </article>
              );
            }
            const scale = currencyMinorUnits(account.statementCurrency || currency);
            const books = account.isForeign ? account.foreignBalance : account.ledgerBalance;
            const statement = account.statementBalance;
            const gap = statement != null && books != null ? abs(sub(dec(statement), dec(books))) : null;
            const hasLines = Boolean(account.lastLineDate || account.unreconciledCount);
            const count = account.unreconciledCount;
            const hasGap = Boolean(gap && !isZero(gap));
            const isReconciled = !failed && !count && hasLines && !hasGap && !account.needsOpeningBalance;
            const cardTone = failed
              ? styles.accountCardDanger
              : count > 0 || hasGap
                ? styles.accountCardAttention
                : !hasLines
                  ? styles.accountCardIdle
                  : "";
            return (
              <article key={account.id} className={`${styles.accountCard} ${cardTone}`}>
                {heading}
                <dl className={styles.balances}>
                  <div><dt>Statement balance</dt><dd>{statement == null ? "—" : formatMoney(statement, scale)}</dd></div>
                  <div><dt>Balance in Tohyee</dt><dd>{books == null ? "—" : formatMoney(books, scale)}</dd></div>
                  <div className={`${styles.difference} ${hasGap ? styles.differenceGap : ""}`}>
                    <dt>Balance difference</dt><dd>{gap ? formatMoney(toFixedString(gap, scale), scale) : "—"}</dd>
                  </div>
                </dl>
                {account.statementBalanceAt ? (
                  <small className={styles.statementDate}>Statement as at {formatDateTime(account.statementBalanceAt)}</small>
                ) : null}
                {failed ? <p className={styles.bad}>Bank feed needs reconnecting</p> : null}
                {account.needsOpeningBalance ? <p className={ui.muted}>Opening balance needed</p> : null}
                <div className={styles.bankActions}>
                  <Link className={count ? styles.reconcile : isReconciled ? styles.reconciled : styles.review} href={hasLines ? href : `${href}?tab=import`}>
                    {count ? `Reconcile ${count} ${count === 1 ? "item" : "items"}` : !hasLines ? "No statement yet: import one" :
                      hasGap ? "Review difference" : account.needsOpeningBalance ? "Review balance" : "All reconciled"}
                  </Link>
                  {hasLines ? <Link className={styles.lines} href={`${href}?tab=lines`}>Statement lines</Link> : null}
                </div>
              </article>
            );
          })}
          {list.total > HOME_BANK_ACCOUNT_LIMIT ? (
            <p className={ui.muted}>
              Showing {HOME_BANK_ACCOUNT_LIMIT} of {list.total} accounts ·{" "}
              <Link href="/operations/bank-accounts">See them all under Banking</Link>
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function HomeTiles({ organisationId }: { organisationId: string }) {
  const { user, current } = useWorkspace();
  const greeting = useGreeting(user.displayName, "Financial overview");
  const modules = useModules(organisationId);
  const home = useHomeSummary(organisationId);
  const dashboard = useDashboardPreferences({ organisationId, page: HOME_PAGE.id, defaultTiles: HOME_DEFAULT_TILE_IDS });
  const pinned = dashboard.tiles.flatMap((tile) => {
    const reference = parseAnalyticsTileReference(tile);
    return reference ? [{ ...reference, reference: tile }] : [];
  });
  const availableDashboards = useApiData<{ dashboards: Dashboard[] }>(pinned.length ? "/api/analytics/dashboards" : null, { organisationId });
  const pinOptions = pinned.map((reference) => {
    const source = availableDashboards.data?.dashboards.find((entry) => entry.id === reference.dashboardId);
    const tile = source?.tiles.find((entry) => entry.id === reference.tileId);
    return {
      id: reference.reference,
      label: tile && source ? `${tile.title} · ${source.name}` : `Analytics tile ${reference.tileId}`,
    };
  });
  // Jobs and Sales pipeline are offered once they'd have something to show.
  const jobsExist = useApiData<{ jobs: JobSummary[] }>("/api/jobs", { organisationId }).data?.jobs.length ?? 0;
  const offered = HOME_TILES.filter((tile) => (tile.id === "jobs" ? jobsExist > 0 || dashboard.tiles.includes("jobs") : tile.id === "sales_pipeline" ? modules?.crm === true || dashboard.tiles.includes("sales_pipeline") : true));
  const tileOptions = [...offered, ...pinOptions];
  if (home.error) return <><DashboardGreeting organisation={current?.displayName} title={greeting} /><Notice tone="error">{home.error}</Notice></>;
  const summary = home.data;
  if (!summary) return <><DashboardGreeting organisation={current?.displayName} title={greeting} /><div className={styles.loading} role="status" aria-label="Loading financial summary"><span>Loading financial summary…</span><div className={styles.skeleton} /></div></>;
  const chartRows = summary.profitByMonth.map((point) => ({ month: point.monthStart, netProfit: point.netProfit }));
  return (
    <>
      {dashboard.error ? <Notice tone="error">{dashboard.error}</Notice> : null}
      <PageDashboardFrame
        title={greeting}
        organisation={current?.displayName}
        overview={<BankHealth organisationId={organisationId} currency={summary.currencyCode} />}
        overviewBelowCards
        hidden={dashboard.hidden}
        onToggleHidden={() => dashboard.setHidden(!dashboard.hidden)}
        customise={
          <>
            <DashboardTileSlots<string>
              tiles={dashboard.tiles}
              options={tileOptions}
              onChange={(tiles) => dashboard.setTiles(tiles)}
            />
            <StartingCardsNote note={defaultsNote(HOME_PAGE.id, { role: current?.role ?? "viewer" })} customised={dashboard.customised} saving={dashboard.saving} onReset={() => void dashboard.reset()} />
          </>
        }
      >
        <div className={styles.grid}>
          {!dashboard.ready ? <div className={styles.skeleton} role="status" aria-label="Loading your tiles" /> : dashboard.tiles.map((tile) => {
            const reference = parseAnalyticsTileReference(tile);
            if (reference) {
              return <PinnedAnalyticsTile key={tile} organisationId={organisationId} dashboardId={reference.dashboardId} tileId={reference.tileId} />;
            }
            if (tile === "jobs") return <JobsTile key={tile} organisationId={organisationId} today={summary.today} />;
            if (tile === "sales_pipeline") return modules?.crm ? <SalesPipelineTile key={tile} organisationId={organisationId} /> : null;
            if (HOME_TILES.some((entry) => entry.id === tile)) {
              return <HomeTile key={tile} tile={tile as HomeTileId} summary={summary} />;
            }
            return null;
          })}
        </div>
      </PageDashboardFrame>
      <div className={styles.split}>
        <div className={styles.stack}>
          <NeedsAttention summary={summary} />
          <RecentActivity summary={summary} />
        </div>
        <div className={styles.stack}>
          <section className={`${styles.tile} ${styles.profit}`} data-brand-chart="" aria-label="Net profit by month">
            <div className={styles.tileTitle}>
              <Link href="/operations/reports?report=pnl">Net profit by month</Link>
              <span className={styles.chartMeta}>{summary.profitByMonth.length ? `${monthLabel(summary.profitByMonth[0].monthStart)} – ${formatDate(summary.today)}` : "This financial year"} · {summary.currencyCode}</span>
            </div>
            <p className={ui.muted}>Accrual profit from the profit and loss report.</p>
            <Chart
              spec={{ kind: "column", category: "month", series: [{ field: "netProfit", label: "Net profit" }], valueFormat: "money", currency: summary.currencyCode }}
              rows={chartRows}
              height={356}
            />
          </section>
        </div>

      </div>
    </>
  );
}
