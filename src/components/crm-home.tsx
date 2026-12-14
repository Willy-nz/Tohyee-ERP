"use client";

import { useGreeting } from "@/components/use-greeting";
import Link from "next/link";
import type { ReactNode } from "react";
import { useApiData } from "@/components/hooks";
import { DashboardCardChooser, DashboardGreeting, PageDashboardFrame, useDashboardPreferences } from "@/components/page-dashboard";
import { BusinessIcon, type BusinessMark } from "./business-icon";
import { Badge, Card, Empty, Notice, ui } from "@/components/ui";
import dashboardStyles from "./crm-dashboard.module.css";
import { useWorkspace } from "@/components/workspace";
import type { CurrencyAmount } from "@/lib/crm/dashboard";
import type { SalesHome, SalesHomeDeal } from "@/lib/crm/sales-home";
import { defaultsNote } from "@/lib/dashboard/defaults";
import { dashboardPage, defaultDashboardTileIds, maxTilesFor } from "@/lib/dashboard/pages";
import { formatDate, formatMoney } from "@/lib/format";
import styles from "./crm-home.module.css";

/*
 * The CRM Home as a sales dashboard (SD1-SD6): the pipeline,
 * conversion and next actions, then the person's own opportunities, tasks
 * and the team's activity. Customise turns cards on or off and orders them,
 * per person; everyone starts with the cards for their kind.
 */

const PAGE = dashboardPage("crm_home")!;
const DEFAULT_IDS = defaultDashboardTileIds(PAGE);

/** Amounts in several currencies, never added together: the base currency without its code. */
export function formatAmounts(amounts: CurrencyAmount[], base: string): string {
  if (amounts.length === 0) return formatMoney("0.00");
  return [...amounts]
    .sort((a, b) => (a.currencyCode === base ? -1 : b.currencyCode === base ? 1 : a.currencyCode.localeCompare(b.currencyCode)))
    .map((entry) => (entry.currencyCode === base ? formatMoney(entry.amount) : `${entry.currencyCode} ${formatMoney(entry.amount)}`))
    .join(" + ");
}

const quarterLabel = (start: string, end: string) => `${formatDate(start)} – ${formatDate(end)}`;

function PipelineCard({ data }: { data: SalesHome }) {
  const { pipeline } = data;
  return (
    <Card title="Pipeline" href="/crm/pipeline" description={`Excluding GST${data.scoped ? ": yours and your team's" : ""}.`}>
      {pipeline.count === 0 ? (
        <Empty>No open opportunities.</Empty>
      ) : (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Stage</th>
                <th className={ui.num}>Opportunities</th>
                <th className={ui.num}>Amount</th>
                <th className={ui.num}>Longest in stage</th>
              </tr>
            </thead>
            <tbody>
              {pipeline.stages.map((stage) => (
                <tr key={stage.stage}>
                  <td className={dashboardStyles.stageCell}>
                    <span className={dashboardStyles.stageBar} style={{ width: `${Math.round((stage.count / Math.max(1, ...pipeline.stages.map((entry) => entry.count))) * 120)}px` }} aria-hidden="true" />
                    <Link href="/crm/pipeline">{stage.stageName}</Link>
                  </td>
                  <td className={ui.num}>{stage.count}</td>
                  <td className={ui.num}>{formatAmounts(stage.amounts, data.baseCurrency)}</td>
                  <td className={ui.num}>{stage.oldestDays === null ? "" : `${stage.oldestDays} ${stage.oldestDays === 1 ? "day" : "days"}`}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Total</th>
                <th className={ui.num}>{pipeline.count}</th>
                <th className={ui.num}>{formatAmounts(pipeline.totals, data.baseCurrency)}</th>
                <th />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}

function ConversionCard({ data }: { data: SalesHome }) {
  const rate = (value: string | null) => (value === null ? "–" : `${value}%`);
  return (
    <Card title="Conversion" href="/crm/dashboard">
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead>
            <tr>
              <th />
              {data.conversion.map((quarter, index) => (
                <th key={quarter.periodStart} className={ui.num}>
                  {index === data.conversion.length - 1 ? "This quarter" : "Last quarter"}
                  <div className={ui.muted}>{quarterLabel(quarter.periodStart, quarter.periodEnd)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row"><Link href="/crm/leads">Leads converted</Link></th>
              {data.conversion.map((quarter) => (
                <td key={quarter.periodStart} className={ui.num}>{quarter.leadsConverted} of {quarter.leadsAdded} · {rate(quarter.leadRate)}</td>
              ))}
            </tr>
            <tr>
              <th scope="row"><Link href="/crm/dashboard">Win rate</Link></th>
              {data.conversion.map((quarter) => (
                <td key={quarter.periodStart} className={ui.num}>{quarter.won} won, {quarter.lost} lost · {rate(quarter.winRate)}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">Won</th>
              {data.conversion.map((quarter) => (
                <td key={quarter.periodStart} className={ui.num}>{formatAmounts(quarter.wonAmounts, data.baseCurrency)}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function DealList({ deals, note }: { deals: SalesHomeDeal[]; note: (deal: SalesHomeDeal) => string }) {
  return (
    <ul className={styles.list}>
      {deals.map((deal) => (
        <li key={deal.id}>
          <Link href={`/crm/opportunities/${deal.id}`}>{deal.name}</Link>
          <span className={ui.muted}>{deal.contactName} · {note(deal)}</span>
        </li>
      ))}
    </ul>
  );
}

function More({ count, shown, href, label }: { count: number; shown: number; href: string; label: string }) {
  return count > shown ? <Link href={href}>{label} ({count})</Link> : null;
}

function NextActionsCard({ data }: { data: SalesHome }) {
  const { tasks, pastClose, noNextStep } = data.nextActions;
  const nothing = tasks.count + pastClose.count + noNextStep.count === 0;
  return (
    <Card title="Next actions">
      {nothing ? <Empty>You&apos;re up to date.</Empty> : null}
      {tasks.count ? (
        <section className={styles.group} aria-label="Tasks due">
          <h3 className={styles.groupTitle}>Tasks due ({tasks.count})</h3>
          <ul className={styles.list}>
            {tasks.items.map((task) => (
              <li key={task.id}>
                {task.href ? <Link href={task.href}>{task.title}</Link> : <span>{task.title}</span>}
                <span className={ui.muted}>
                  {task.about ? `${task.about} · ` : ""}Due {formatDate(task.dueDate)} {task.overdue ? <Badge tone="red">Overdue</Badge> : null}
                </span>
              </li>
            ))}
          </ul>
          <More count={tasks.count} shown={tasks.items.length} href="/crm/tasks" label="All my tasks" />
        </section>
      ) : null}
      {pastClose.count ? (
        <section className={styles.group} aria-label="Past their close date">
          <h3 className={styles.groupTitle}>Past their close date ({pastClose.count})</h3>
          <p className={ui.muted}>Move the date, or mark them won or lost.</p>
          <DealList deals={pastClose.items} note={(deal) => `${deal.stageName}, closing ${deal.closeDate ? formatDate(deal.closeDate) : ""}`} />
          <More count={pastClose.count} shown={pastClose.items.length} href="/crm/pipeline" label="Open the pipeline" />
        </section>
      ) : null}
      {noNextStep.count ? (
        <section className={styles.group} aria-label="No next step">
          <h3 className={styles.groupTitle}>No next step ({noNextStep.count})</h3>
          <p className={ui.muted}>Open opportunities with no task still to do.</p>
          <DealList deals={noNextStep.items} note={(deal) => deal.stageName} />
          <More count={noNextStep.count} shown={noNextStep.items.length} href="/crm/pipeline" label="Open the pipeline" />
        </section>
      ) : null}
    </Card>
  );
}

function GlanceTile({ href, icon, figure, label, note, attention }: { href: string; icon: BusinessMark; figure: ReactNode; label: string; note?: string; attention?: boolean }) {
  return (
    <Link href={href} className={`${styles.tile} ${attention ? styles.attention : ""}`}>
      <BusinessIcon name={icon} size={38} />
      <span className={styles.tileWords}>
        <span className={styles.figure}>{figure}</span>
        <span className={styles.tileLabel}>{label}</span>
        {note ? <span className={styles.tileNote}>{note}</span> : null}
      </span>
    </Link>
  );
}

/**
 * The top of Home (CH1-CH4): what's waiting, as four tiles to tap, and the
 * things people add most. Always there; the cards below are the person's
 * own choice.
 */
function Glance({ data, canWrite }: { data: SalesHome; canWrite: boolean }) {
  const { glance, pipeline, nextActions } = data;
  const due = nextActions.tasks.count;
  return (
    <section className={styles.glance} aria-label="At a glance">
      <div className={styles.tiles}>
        <GlanceTile
          href="/crm/leads"
          icon="funnel"
          figure={glance.openLeads}
          label={glance.openLeads === 1 ? "Open lead" : "Open leads"}
          note={glance.newLeads ? `${glance.newLeads} new` : undefined}
          attention={glance.newLeads > 0}
        />
        {glance.unlinkedConversations !== null ? (
          <GlanceTile
            href="/crm/messages"
            icon="chat"
            figure={glance.unlinkedConversations}
            label={glance.unlinkedConversations === 1 ? "Chat to link" : "Chats to link"}
            note="Instagram and Facebook"
            attention={glance.unlinkedConversations > 0}
          />
        ) : null}
        <GlanceTile
          href="/crm/pipeline"
          icon="pipeline"
          figure={pipeline.count}
          label={pipeline.count === 1 ? "Open opportunity" : "Open opportunities"}
          note={pipeline.count ? `${formatAmounts(pipeline.totals, data.baseCurrency)} excl. GST` : undefined}
        />
        <GlanceTile href="/crm/tasks" icon="checklist" figure={due} label={due === 1 ? "Task due" : "Tasks due"} attention={due > 0} />
      </div>
      {canWrite ? (
        <div className={styles.quick}>
          <Link className={styles.quickLink} href="/crm/leads?new=1">+ Lead</Link>
          <Link className={styles.quickLink} href="/crm/people?new=1">+ Person</Link>
          <Link className={styles.quickLink} href="/crm/pipeline?new=1">+ Opportunity</Link>
          <Link className={styles.quickLink} href="/crm/tasks?new=1">+ Task</Link>
        </div>
      ) : null}
    </section>
  );
}

/** Before there's anything in the CRM (CH4): where to start, instead of a page of empty cards. */
function GettingStarted({ data }: { data: SalesHome }) {
  return (
    <Card title="Start here">
      <ul className={styles.start}>
        <li>
          <BusinessIcon name="funnel" size={40} />
          <span>
            <Link href="/crm/leads?new=1">Add a lead</Link>
            <span className={ui.muted}>Someone who&apos;s asked about buying.</span>
          </span>
        </li>
        <li>
          <BusinessIcon name="crm" size={40} />
          <span>
            <Link href="/crm/people?new=1">Add a person</Link>
            <span className={ui.muted}>A customer or someone at a company you deal with.</span>
          </span>
        </li>
        {data.glance.unlinkedConversations !== null ? (
          <li>
            <BusinessIcon name="chat" size={40} />
            <span>
              <Link href="/crm/messages">Bring in Instagram and Facebook messages</Link>
              <span className={ui.muted}>Read them here and start leads from them.</span>
            </span>
          </li>
        ) : null}
        <li>
          <BusinessIcon name="pipeline" size={40} />
          <span>
            <Link href="/crm/pipeline?new=1">Add an opportunity</Link>
            <span className={ui.muted}>A sale you&apos;re working on, with its amount and stage.</span>
          </span>
        </li>
      </ul>
    </Card>
  );
}

/** The CRM Home's frame: the person's cards in their order, with Customise and Hide. */
export function CrmHomeDashboard({ organisationId, cards }: { organisationId: string; cards: Record<string, ReactNode> }) {
  const { user, current, canCrm } = useWorkspace();
  const greeting = useGreeting(user.displayName, "Sales overview");
  const sales = useApiData<SalesHome>("/api/crm/sales-home", { organisationId });
  const dashboard = useDashboardPreferences({ organisationId, page: PAGE.id, defaultTiles: DEFAULT_IDS });
  const salesCard = (render: (data: SalesHome) => ReactNode, label: string) =>
    sales.error ? <Notice tone="error">{sales.error}</Notice> : sales.data ? render(sales.data) : <Card title={label}><p role="status" className={ui.muted}>Loading…</p></Card>;
  // A card with nothing in it isn't shown (CH3): the tiles above already say "0".
  const quiet = (quarter: SalesHome["conversion"][number]) => quarter.leadsAdded + quarter.leadsConverted + quarter.won + quarter.lost === 0;
  const all: Record<string, ReactNode> = {
    ...cards,
    pipeline: salesCard((data) => (data.pipeline.count === 0 ? null : <PipelineCard data={data} />), "Pipeline"),
    conversion: salesCard((data) => (data.conversion.every(quiet) ? null : <ConversionCard data={data} />), "Conversion"),
    next_actions: salesCard(
      (data) => (data.nextActions.tasks.count + data.nextActions.pastClose.count + data.nextActions.noNextStep.count === 0 ? null : <NextActionsCard data={data} />),
      "Next actions",
    ),
  };
  const shown = dashboard.tiles.filter((tile) => all[tile]);
  return (
    <>
      {dashboard.error ? <Notice tone="error">{dashboard.error}</Notice> : null}
      {sales.data && !sales.data.glance.started ? (
        <>
          <DashboardGreeting title={greeting} />
          <Glance data={sales.data} canWrite={canCrm("write")} />
          <GettingStarted data={sales.data} />
        </>
      ) : (
      <PageDashboardFrame
        title={greeting}
        overview={sales.data ? <Glance data={sales.data} canWrite={canCrm("write")} /> : null}
        hidden={dashboard.hidden}
        onToggleHidden={() => dashboard.setHidden(!dashboard.hidden)}
        customise={
          <DashboardCardChooser
            tiles={dashboard.tiles}
            options={[...PAGE.cards]}
            maxTiles={maxTilesFor(PAGE)}
            saving={dashboard.saving}
            onChange={(tiles) => dashboard.setTiles(tiles)}
            intro="Choose the cards on your CRM Home and their order. Only you see this choice."
            startingNote={defaultsNote(PAGE.id, { role: current?.role ?? "viewer" })}
            customised={dashboard.customised}
            onReset={() => void dashboard.reset()}
          />
        }
      >
        {dashboard.ready ? (
          <div className={styles.cards}>
            {shown.map((tile) => (
              <div key={tile}>{all[tile]}</div>
            ))}
            {shown.length === 0 ? <p className={ui.muted}>Nothing waiting. Cards show here when there&apos;s something in them.</p> : null}
          </div>
        ) : (
          <p role="status" className={ui.muted}>Loading…</p>
        )}
      </PageDashboardFrame>
      )}
    </>
  );
}
