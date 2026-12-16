"use client";

import { useEffect, useRef, useState } from "react";
import { AccountSelect, Money, useAccounts } from "@/components/books";
import { PeriodBars } from "@/components/crm-period-bars";
import { DateInput } from "@/components/date-input";
import { useApiData } from "@/components/hooks";
import { RecordExtrasPanel } from "@/components/records/record-extras";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage, newIdempotencyKey } from "@/lib/client/api";
import { formatDate, todayInBrowser } from "@/lib/format";
import type { Batch, BatchItem, BatchMoney, StillToPay } from "@/lib/workshop/batches";
import { BATCH_FINISH_WORDS, BATCH_FINISHES, RATE_BASES, RATE_BASIS_WORDS, type Rate } from "@/lib/workshop/cost-rules";
import type { WorkshopSummary } from "@/lib/workshop/board";
import { SPLIT_METHODS, SPLIT_WORDS, type SplitMethod } from "@/lib/workshop/cost-rules";
import type { CostLine, CostSplit, JobCost, WorkInProgress } from "@/lib/workshop/costs";
import type { Job, JobBatchLine, JobEvent, JobProduct, StatusTag, WorkshopSettings } from "@/lib/workshop/jobs";
import styles from "./workshop.module.css";
import { WorkshopJobList } from "./workshop-job-list";
import { inJobWindow, matchesJob as matches, type JobWindow } from "@/lib/workshop/job-filters";
import { BATCH_WORDS, type BatchKind, PRODUCT_KIND_WORDS, PRODUCT_KINDS, RECORDED_STAGES, type RecordedStage, type Stage, STAGE_WORDS, STAGES, WAITING_WORDS, STATUS_TAG_STAGES, STATUS_TAG_WORDS, byUrgency, JOB_PURPOSES, JOB_PURPOSE_WORDS, type JobUrgency, type UrgencyLevel, URGENCY_LEVELS, URGENCY_WORDS } from "@/lib/workshop/rules";

/*
 * Workshop (WK1-WK16): each made-to-order job under what it's waiting on,
 * the oldest first; a job's stages with their days; pieces sent away for
 * casting or plating in batches, and what came back. Most stages are worked
 * out from the shop, the books and the batches; a person records only the
 * ones nothing else can tell.
 */

type JobDetail = Job & { events: JobEvent[]; batches: JobBatchLine[]; kit: Pick<Job, "id" | "orderName" | "description"> | null; costs: JobCost[]; costTotal: string; inWorkInProgress: string };
export type BatchDetail = Batch & { items: BatchItem[]; money: BatchMoney };
type View = "dashboard" | "board" | "list" | "batches" | "costs" | "setup";
type Costs = { setUp: false } | { setUp: true; workInProgress: WorkInProgress; lines: CostLine[]; splits: CostSplit[] };
const VIEWS: View[] = ["dashboard", "board", "list", "batches", "costs", "setup"];
const VIEW_WORDS: Record<View, string> = { dashboard: "Overview", board: "Board", list: "Jobs", batches: "Batches", costs: "Costs", setup: "Settings" };
/** What the list is narrowed to: set from the dashboard's figures, or by hand. */
type ListFilter = { range?: JobWindow; state: "open" | "done" | "cancelled"; stage: Stage | ""; only: "" | "late" | "redo" | "away" | "customer" };
const ALL_OPEN: ListFilter = { state: "open", stage: "", only: "" };

const jobTitle = (job: Pick<Job, "orderName" | "description">) => (job.orderName ? `${job.orderName} · ${job.description}` : job.description);
const sendableTo = (job: Job): BatchKind | null => (job.waitingOn === "sent_to_casting" ? "casting" : job.waitingOn === "sent_to_plating" ? "plating" : null);
const daysWords = (days: number | null) => (days === null ? "" : days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"}`);
/** A piece's "Back" in a batch: the day it came back (the latest it can have been when it was marked back because the piece was sent, WKF1), and why it's to redo. */
function backWords(item: Pick<BatchItem, "receivedOn" | "receivedWhenSent" | "outcome" | "outcomeNote">): string {
  if (!item.receivedOn) return "Away";
  const day = item.receivedWhenSent ? `date unknown (by ${formatDate(item.receivedOn)}), sent to the client` : formatDate(item.receivedOn);
  return item.outcome === "redo" ? `${day}, to redo${item.outcomeNote ? `: ${item.outcomeNote}` : ""}` : day;
}
const isAway = (job: Job) => job.waitingOn === "casting_received" || job.waitingOn === "plating_received";
const waitingOnCustomer = (job: Job) => job.waitingOn === "impression_received" && (job.kind === "kit" ? job.reached === "kit_sent" : job.stages.some((entry) => entry.stage === "kit_sent" && entry.on !== null));
// Refresh the data in place so editing a job keeps the board position and filters.
function useJobRefresh(changes: number, reload: () => void) {
  const previous = useRef(changes);
  useEffect(() => {
    if (previous.current !== changes) reload();
    previous.current = changes;
  }, [changes, reload]);
}

export type WorkshopView = View;

/** `view`: the tab it opens on; each has its own page so the Workshop menu can open it. `job`: a job to open, e.g. from its invoice (WKI1). */
export function Workshop({ organisationId, view: firstView = "dashboard", job: firstJob = null }: { organisationId: string; view?: View; job?: string | null }) {
  const { can } = useWorkspace();
  const canEdit = can("bookkeeper");
  const settings = useApiData<{ settings: WorkshopSettings }>("/api/workshop/settings", { organisationId });
  const [view, setView] = useState<View>(firstView);
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = tabs.current;
    const active = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!bar || !active) return;
    const offset = active.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    if (offset < 0 || offset + active.offsetWidth > bar.clientWidth) {
      bar.scrollLeft += offset - (bar.clientWidth - active.offsetWidth) / 2;
    }
  }, [view, settings.data?.settings.enabled]);
  const [filter, setFilter] = useState<ListFilter>(ALL_OPEN);
  const [openJob, setOpenJob] = useState<string | null>(firstJob);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Bumped when a job changes in the panel, so the view behind it reads again.
  const [changes, setChanges] = useState(0);
  if (settings.error) return <Notice tone="error">{settings.error}</Notice>;
  if (!settings.data) return <p role="status">Loading Workshop…</p>;
  if (!settings.data.settings.enabled) return <Empty picture="inspect">Workshop is turned off for this organisation. An admin can turn it on in Settings › Modules.</Empty>;
  const show = (next: ListFilter) => {
    setSearch("");
    setFilter(next);
    setView("list");
  };
  return (
    <div className={`${ui.stack} ${styles.workshop}`}>
      <div ref={tabs} className={styles.tabs} role="tablist" aria-label="Workshop">
        {VIEWS.map((name) => (
          <button key={name} type="button" role="tab" aria-selected={view === name} className={`${styles.tab} ${view === name ? styles.tabOn : ""}`} onClick={() => { setView(name); setBatchId(null); }}>
            {VIEW_WORDS[name]}
          </button>
        ))}
      </div>
      {view === "dashboard" ? <Dashboard key={changes} organisationId={organisationId} onShow={show} onOpen={setOpenJob} onBatches={(id) => { setBatchId(id); setView("batches"); }} onCosts={() => setView("costs")} /> : null}
      {view === "board" ? <Board changes={changes} search={search} setSearch={setSearch} organisationId={organisationId} canEdit={canEdit} onOpen={setOpenJob} /> : null}
      {view === "list" ? <JobList changes={changes} search={search} setSearch={setSearch} organisationId={organisationId} canEdit={canEdit} filter={filter} onFilter={setFilter} onOpen={setOpenJob} /> : null}
      {view === "batches" ? <Batches initialBatch={batchId} onJobs={() => show(ALL_OPEN)} organisationId={organisationId} canEdit={canEdit} /> : null}
      {view === "costs" ? <CostsView organisationId={organisationId} canEdit={canEdit} /> : null}
      {view === "setup" ? <SetUp organisationId={organisationId} canEdit={canEdit} canAdmin={can("admin")} settings={settings.data.settings} onChanged={settings.reload} /> : null}
      {openJob ? <JobDrawer organisationId={organisationId} jobId={openJob} canEdit={canEdit} onClose={() => setOpenJob(null)} onChanged={() => setChanges((count) => count + 1)} /> : null}
    </div>
  );
}

// Dashboard (WKB6-WKB8) -----------------------------------------------------------------------

function Dashboard({ organisationId, onShow, onOpen, onBatches, onCosts }: { organisationId: string; onShow: (filter: ListFilter) => void; onOpen: (jobId: string) => void; onBatches: (id: string) => void; onCosts: () => void }) {
  const loaded = useApiData<{ summary: WorkshopSummary }>("/api/workshop/summary", { organisationId });
  if (loaded.error) return <Notice tone="error">{loaded.error}</Notice>;
  const summary = loaded.data?.summary;
  if (!summary) return <p role="status">Loading overview…</p>;
  if (summary.active === 0 && summary.finishedByWeek.every((week) => week.jobs === 0)) {
    return <div className={styles.panel}><h2 className={styles.panelTitle}>No jobs yet</h2><span>Shop orders will appear here. You can also start a job in Jobs.</span><Button onClick={() => onShow(ALL_OPEN)}>Open jobs</Button></div>;
  }
  const kpis: Array<{ label: string; value: number; filter: ListFilter; tone?: "alert" | "warn" }> = [
    { label: "Open jobs", value: summary.active, filter: ALL_OPEN },
    { label: "Late", value: summary.late, filter: { ...ALL_OPEN, only: "late" }, tone: summary.late > 0 ? "alert" : undefined },
    { label: "Due today", value: summary.dueToday, filter: { ...ALL_OPEN, range: { kind: "due", today: summary.today } } },
    { label: "To redo", value: summary.toRedo, filter: { ...ALL_OPEN, only: "redo" }, tone: summary.toRedo > 0 ? "warn" : undefined },
    { label: "With customers", value: summary.waitingOnCustomer, filter: { ...ALL_OPEN, only: "customer" } },
    { label: "Casting or plating", value: summary.away, filter: { ...ALL_OPEN, only: "away" } },
    { label: "Sent · last 7 days", value: summary.doneThisWeek, filter: { range: { kind: "finished", today: summary.today }, state: "done", stage: "", only: "" } },
  ];
  const most = Math.max(1, ...summary.byStage.map((entry) => entry.jobs));
  return (
    <div className={ui.stack}>
      <div className={styles.kpis}>
        {kpis.map((kpi) => (
          <button key={kpi.label} type="button" className={`${styles.kpi} ${kpi.tone === "alert" ? styles.kpiAlert : kpi.tone === "warn" ? styles.kpiWarn : ""}`} onClick={() => onShow(kpi.filter)}>
            <span className={styles.kpiValue}>{kpi.value}</span>
            <span className={styles.kpiLabel}>{kpi.label}</span>
          </button>
        ))}
        {summary.workInProgress !== null ? (
          <button type="button" className={`${styles.kpi} ${styles.wipTile}`} onClick={onCosts}>
            <span className={styles.kpiValue}>
              <Money value={summary.workInProgress} />
            </span>
            <span className={styles.kpiLabel}>Work in progress</span>
          </button>
        ) : null}
      </div>
      <div className={styles.columns}>
        <div className={ui.stack}>
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Open jobs by next stage</h2>
            </div>
            <div className={styles.stageBars}>
              {summary.byStage.map((entry) => (
                <button key={entry.stage} type="button" className={styles.stageBar} onClick={() => onShow({ ...ALL_OPEN, stage: entry.stage })}>
                  <span>{WAITING_WORDS[entry.stage]}</span>
                  <span className={styles.stageBarTrack}>
                    <span className={styles.stageBarFill} style={{ width: `${Math.round((entry.jobs / most) * 100)}%` }} />
                  </span>
                  <span className={styles.stageBarCount}>{entry.jobs}</span>
                </button>
              ))}
            </div>
          </section>
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Finished each week</h2>
              <span className={styles.muted}>Jobs sent, by the week starting</span>
            </div>
            <PeriodBars label="Jobs finished each week" bars={summary.finishedByWeek.map((week) => ({ period: `${Number(week.weekStarting.slice(8))}/${Number(week.weekStarting.slice(5, 7))}`, value: week.jobs, text: String(week.jobs) }))} />
          </section>
        </div>
        <div className={ui.stack}>
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Needs attention</h2>
              <span className={styles.muted}>{summary.attention.length === 0 ? "" : `${summary.attention.length} job${summary.attention.length === 1 ? "" : "s"}`}</span>
            </div>
            {summary.attention.length === 0 ? (
              <p className={styles.muted}>Nothing late, nothing to redo and nothing waiting too long.</p>
            ) : (
              <ul className={styles.rows}>
                {summary.attention.map((entry) => (
                  <li key={entry.jobId}>
                    <button type="button" className={`${styles.rowButton} ${styles.rowMarked} ${LEVEL_CLASS[entry.level]}`} onClick={() => onOpen(entry.jobId)}>
                      <span className={styles.rowTitle}>{jobTitle(entry)}</span>
                      <span className={styles.muted}>{entry.contactName ?? ""}</span>
                      <span className={styles.rowWhy}>{entry.why}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Batches away</h2>
            </div>
            {summary.batchesAway.length === 0 ? (
              <p className={styles.muted}>Nothing is away.</p>
            ) : (
              <ul className={styles.rows}>
                {summary.batchesAway.map((batch) => (
                  <li key={batch.batchId}>
                    <button type="button" className={styles.rowButton} onClick={() => onBatches(batch.batchId)}>
                      <span className={styles.rowTitle}>{`${BATCH_WORDS[batch.kind]}, sent ${formatDate(batch.sentOn)}`}</span>
                      <span className={styles.muted}>{daysWords(batch.days)}</span>
                      <span className={styles.rowWhy}>{`${batch.back} of ${batch.pieces} back`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

// Board (WKB1-WKB5) ---------------------------------------------------------------------------

/** How long a finished job stays in the board's last column. */
const DONE_SHOWN_DAYS = 14;

function Board({ changes, search, setSearch, organisationId, canEdit, onOpen }: { changes: number; search: string; setSearch: (value: string) => void; organisationId: string; canEdit: boolean; onOpen: (jobId: string) => void }) {
  const jobs = useApiData<{ jobs: Job[] }>("/api/workshop/jobs", { organisationId, state: "all" });
  useJobRefresh(changes, jobs.reload);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [guide, setGuide] = useState(false);
  const [show, setShow] = useState<"all" | "piece" | "kit">("all");
  const [over, setOver] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const all = (jobs.data?.jobs ?? []).filter((job) => (show === "all" || job.kind === show) && matches(job, search));
  // A job sits in the column of the stage it has reached; one with nothing yet sits in the first.
  const shown = all.filter((job) => job.state === "open" || (job.state === "done" && (job.daysAtStage ?? 0) <= DONE_SHOWN_DAYS));
  const columnOf = (job: Job): Stage => job.reached ?? "invoiced";
  const columns = STAGES.filter((stage) => stage !== "paid" || shown.some((job) => columnOf(job) === "paid")).map((stage) => ({ stage, jobs: shown.filter((job) => columnOf(job) === stage).sort(byUrgency) }));
  // The board reaches the foot of the window, wherever it starts, so its sideways scroll bar is always on screen.
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [boardHeight, setBoardHeight] = useState<number | null>(null);
  const hasJobs = shown.length > 0;
  useEffect(() => {
    const fit = () => {
      const top = boardRef.current?.getBoundingClientRect().top;
      if (top !== undefined) setBoardHeight(Math.max(Math.round(window.innerHeight - Math.max(top, 0) - 12), 320));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [hasJobs, error, hideEmpty, guide]);
  const columnName = (stage: Stage) => (stage === "invoiced" ? "New" : STAGE_WORDS[stage]);
  // A column and its name along the top both take a dropped card.
  const dropOn = (stage: Stage) => ({
    onDragOver: (event: React.DragEvent) => {
      if (!canEdit) return;
      event.preventDefault();
      setOver(stage);
    },
    onDragLeave: () => setOver((current) => (current === stage ? null : current)),
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      setOver(null);
      if (canEdit) void move(event.dataTransfer.getData("text/plain"), stage);
    },
  });
  const move = async (jobId: string, stage: Stage) => {
    const job = shown.find((entry) => entry.id === jobId);
    if (!job || columnOf(job) === stage) return;
    setMoving(jobId);
    setError(null);
    try {
      await api(`/api/workshop/jobs/${jobId}/move`, { method: "POST", body: { organisationId, stage } });
    } catch (failure) {
      // Nothing was changed: the card stays where it was, with why.
      setError(errorMessage(failure));
    } finally {
      setMoving(null);
      jobs.reload();
    }
  };
  return (
    <div className={ui.stack}>
      <div className={styles.findRow}>
        <input type="search" aria-label="Search board" value={search} maxLength={100} placeholder="Order, customer, item or invoice" onChange={(event) => setSearch(event.target.value)} />
        <select aria-label="Job type" value={show} onChange={(event) => setShow(event.target.value as typeof show)}>
          <option value="all">All types</option>
          <option value="piece">Pieces</option>
          <option value="kit">Kits</option>
        </select>
      </div>
      <div className={styles.boardOptions}>
        <label className={styles.checkRow}><input type="checkbox" checked={hideEmpty} onChange={(event) => setHideEmpty(event.target.checked)} /> Hide empty stages</label>
        <details className={styles.legend} onToggle={(event) => setGuide(event.currentTarget.open)}>
          <summary>Board guide</summary>
          <UrgencyKey />
          {canEdit ? <p>Drag a job to a stage or use Move to on its card. Finished jobs stay here for {DONE_SHOWN_DAYS} days.</p> : null}
        </details>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {jobs.error ? <Notice tone="error">{jobs.error}</Notice> : null}
      {jobs.data && shown.length === 0 ? <Empty picture="inspect">{search.trim() || show !== "all" ? "No matching jobs." : "No current jobs."}</Empty> : null}
      {shown.length > 0 ? (
        // The stages along the top are the way across the board (and somewhere to drop a card), so nobody
        // scrolls to the foot of a long column to reach the next one. The board is as tall as the window:
        // each column scrolls by itself.
        <nav className={styles.stageStrip} aria-label="Stages">
          {columns.filter((column) => !hideEmpty || column.jobs.length > 0).map((column) => (
            <button
              key={column.stage}
              type="button"
              className={`${styles.stageChip} ${column.jobs.length === 0 ? styles.stageChipEmpty : ""} ${over === column.stage ? styles.stageChipOver : ""}`}
              onClick={() => document.getElementById(`workshop-column-${column.stage}`)?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" })}
              {...dropOn(column.stage)}
            >
              {columnName(column.stage)}
              <span className={styles.count}>{column.jobs.length}</span>
            </button>
          ))}
        </nav>
      ) : null}
      {shown.length > 0 ? (
        <div className={styles.board} ref={boardRef} style={boardHeight ? { height: boardHeight } : undefined}>
          {columns.filter((column) => !hideEmpty || column.jobs.length > 0).map((column) => (
            <section
              key={column.stage}
              id={`workshop-column-${column.stage}`}
              className={`${styles.column} ${column.jobs.length === 0 ? styles.columnSlim : ""} ${over === column.stage ? styles.columnOver : ""}`}
              aria-label={`${columnName(column.stage)}, ${column.jobs.length}`}
              title={column.jobs.length === 0 ? (column.stage === "sent_to_client" ? `None in the last ${DONE_SHOWN_DAYS} days` : "None") : undefined}
              {...dropOn(column.stage)}
            >
              <header className={styles.columnHead}>
                <span>{columnName(column.stage)}</span>
                <span className={styles.count}>{column.jobs.length}</span>
              </header>
              {column.jobs.map((job) => (
                <BoardCard key={job.id} organisationId={organisationId} job={job} canEdit={canEdit} moving={moving === job.id} onOpen={() => onOpen(job.id)} onMove={(stage) => void move(job.id, stage)} />
              ))}
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const LEVEL_CLASS: Record<UrgencyLevel, string> = { overdue: styles.levelOverdue, rush: styles.levelRush, soon: styles.levelSoon, slow: styles.levelSlow, normal: "" };

/** The short reason on a card (WKB9): the same rule that orders the cards and colours them. */
function urgencyWords(urgency: JobUrgency): string | null {
  const due = urgency.dueIn;
  if (urgency.rank === 0 && due !== null) return `${-due} day${due === -1 ? "" : "s"} overdue`;
  if (urgency.rank === 3 && due !== null) return due === 0 ? "Due today" : `Due in ${due} day${due === 1 ? "" : "s"}`;
  return urgency.why;
}

/** What the colours mean, in the order the cards are sorted. */
function UrgencyKey() {
  return (
    <ul className={styles.key} aria-label="What the colours mean. Cards are in this order.">
      {URGENCY_LEVELS.map((level) => (
        <li key={level} className={LEVEL_CLASS[level]}>
          <span className={styles.keyMark} aria-hidden="true" />
          {URGENCY_WORDS[level]}
        </li>
      ))}
    </ul>
  );
}

function BoardCard({ organisationId, job, canEdit, moving, onOpen, onMove }: { organisationId: string; job: Job; canEdit: boolean; moving: boolean; onOpen: () => void; onMove: (stage: Stage) => void }) {
  const tone = `${styles.marked} ${LEVEL_CLASS[job.urgency.level]}`;
  const why = urgencyWords(job.urgency);
  return (
    <article
      className={`${styles.card} ${tone} ${moving ? styles.cardMoving : ""}`}
      draggable={canEdit}
      tabIndex={0}
      aria-label={jobTitle(job)}
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", job.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) onOpen();
      }}
    >
      <div className={styles.cardTop}>
        <span className={styles.cardOrder}>{job.orderName ?? (job.kind === "kit" ? "Kit" : "Job")}</span>
        <span className={styles.cardDays}>{job.state === "open" ? daysWords(job.daysAtStage) : ""}</span>
      </div>
      <div className={styles.cardBody}>
        <div>
          <div className={styles.cardWhat}>{job.description}</div>
          <div className={styles.cardWho}>{job.contactName ?? ""}</div>
        </div>
        {job.photoId ? (
          // The job's own newest photo, straight from its files.
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.thumb} alt="" loading="lazy" src={`/api/records/workshop-job/${job.id}/attachments/${job.photoId}?organisationId=${encodeURIComponent(organisationId)}`} />
        ) : null}
      </div>
      {job.state === "open" && job.waitingOn ? <div className={styles.nextStage}><span>{WAITING_WORDS[job.waitingOn]}</span>{job.dueOn ? <span>Due {formatDate(job.dueOn)}</span> : null}</div> : null}
      <div className={styles.cardFoot}>
        {job.kind === "kit" ? <Badge tone="blue">Kit</Badge> : null}
        {job.metal ? <Badge tone="neutral">{job.plated ? `${job.metal}, plated` : job.metal}</Badge> : null}
        {job.rush && job.urgency.level !== "rush" ? <Badge tone="blue">Rush</Badge> : null}
        {job.check ? <Badge tone="amber">Check in the shop</Badge> : null}
        {job.purpose ? <Badge tone="neutral">{JOB_PURPOSE_WORDS[job.purpose]}</Badge> : null}
        {job.remadeOn && job.state === "open" ? <Badge tone="amber">Remake</Badge> : null}
        {why ? <span className={styles.why}>{why}</span> : null}
        {canEdit ? (
          // The same move as dragging, for a keyboard or a phone.
          <select
            className={styles.move}
            aria-label={`Move ${jobTitle(job)} to`}
            value=""
            disabled={moving}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              if (event.target.value) onMove(event.target.value as Stage);
            }}
          >
            <option value="">Move to…</option>
            {job.stages
              .filter((entry) => entry.stage !== (job.reached ?? "invoiced") && entry.stage !== "invoiced" && entry.stage !== "paid")
              .map((entry) => (
                <option key={entry.stage} value={entry.stage}>
                  {STAGE_WORDS[entry.stage]}
                </option>
              ))}
          </select>
        ) : null}
      </div>
    </article>
  );
}

// List (WK10) ---------------------------------------------------------------------------------

function JobList({ changes, search, setSearch, organisationId, canEdit, filter, onFilter, onOpen }: { changes: number; search: string; setSearch: (value: string) => void; organisationId: string; canEdit: boolean; filter: ListFilter; onFilter: (filter: ListFilter) => void; onOpen: (jobId: string) => void }) {
  const review = useRef<HTMLDialogElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const jobs = useApiData<{ jobs: Job[] }>("/api/workshop/jobs", { organisationId, state: filter.state });
  useJobRefresh(changes, jobs.reload);
  const [picked, setPicked] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const list = (jobs.data?.jobs ?? []).filter(
    (job) =>
      matches(job, search) &&
      inJobWindow(job, filter.range) &&
      (filter.stage === "" || job.waitingOn === filter.stage) &&
      (filter.only === "" || (filter.only === "late" ? job.late : filter.only === "redo" ? job.redo !== null : filter.only === "away" ? isAway(job) : waitingOnCustomer(job))),
  );
  if (filter.state === "open") list.sort(byUrgency);
  const pickedJobs = (jobs.data?.jobs ?? []).filter((job) => filter.state === "open" && picked.includes(job.id) && sendableTo(job) !== null);
  const pickedKind = pickedJobs.length > 0 ? sendableTo(pickedJobs[0]) : null;
  const mixed = pickedJobs.some((job) => sendableTo(job) !== pickedKind);
  const activeFilters = [
    filter.state === "done" ? "Finished" : filter.state === "cancelled" ? "Cancelled" : "",
    filter.range?.kind === "due" ? "Due today" : filter.range ? "Last 7 days" : "",
    filter.stage ? WAITING_WORDS[filter.stage] : "",
    filter.only ? { late: "Late", redo: "Redo", customer: "With customers", away: "Away" }[filter.only] : "",
  ].filter(Boolean);
  const toggle = (job: Job) => {
    const kind = sendableTo(job);
    if (!kind) return;
    if (!picked.includes(job.id) && pickedKind && pickedKind !== kind) return;
    if (picked.includes(job.id)) setPicked(picked.filter((id) => id !== job.id));
    else setPicked([...picked, job.id]);
  };
  return (
    <div className={`${ui.stack} ${styles.jobView}`}>
      <div className={styles.jobActions}>
        <h2 aria-live="polite">{jobs.data ? `${list.length} ${list.length === 1 ? "job" : "jobs"}` : "Loading…"}</h2>
        {canEdit && !adding ? (
          <Button onClick={() => setAdding(true)}>
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M10 3v14M3 10h14" /></svg>
            New job
          </Button>
        ) : null}
      </div>
      <div className={styles.jobSearch}>
        <label>
          <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="m15.5 15.5 5 5" /></svg>
          <input type="search" value={search} aria-label="Search orders, customers, items and invoices" maxLength={100} placeholder="Search jobs" onChange={(event) => setSearch(event.target.value)} />
        </label>
        <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
          <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" fill="none" aria-hidden="true">
            <path d="M3 7h3m6 0h9M3 17h9m6 0h3" /><circle cx="9" cy="7" r="3" /><circle cx="15" cy="17" r="3" />
          </svg>
          Filters{activeFilters.length ? ` (${activeFilters.length})` : ""}
        </button>
      </div>
      {filtersOpen ? <div className={styles.tools}>
        <Field label="Show">
          <select value={filter.state} onChange={(event) => { setPicked([]); onFilter({ state: event.target.value as ListFilter["state"], stage: "", only: "" }); }}>
            <option value="open">Open</option>
            <option value="done">Finished</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </Field>
        {filter.state === "open" ? (
          <>
            <Field label="Waiting on">
              <select value={filter.stage} onChange={(event) => onFilter({ ...filter, stage: event.target.value as Stage | "" })}>
                <option value="">Any stage</option>
                {STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {STAGE_WORDS[stage]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Only">
              <select value={filter.only} onChange={(event) => onFilter({ ...filter, only: event.target.value as ListFilter["only"] })}>
                <option value="">Everything</option>
                <option value="late">Late</option>
                <option value="redo">To redo</option>
                <option value="customer">Waiting on customers</option>
                <option value="away">Away at casting or plating</option>
              </select>
            </Field>
          </>
        ) : null}
      </div> : null}
      {activeFilters.length || search ? (
        <div className={styles.filterSummary}>
          <span>{activeFilters.join(" · ")}</span>
          <button type="button" className={styles.reset} onClick={() => { setSearch(""); onFilter(ALL_OPEN); }}>Clear filters</button>
        </div>
      ) : null}
      {adding ? (
        <AddJob
          organisationId={organisationId}
          onDone={(id) => {
            setAdding(false);
            jobs.reload();
            if (id) onOpen(id);
          }}
        />
      ) : null}
      {jobs.error ? <Notice tone="error">{jobs.error}</Notice> : null}
      {canEdit && mixed ? <Notice tone="error">The jobs changed. Deselect the casting or plating pieces before sending a batch.</Notice> : null}
      {jobs.data && list.length === 0 ? <Empty picture="inspect">{!filter.range && filter.state === "open" && filter.stage === "" && filter.only === "" && search.trim() === "" ? "No open jobs." : "Nothing matches."}</Empty> : null}
      {list.length > 0 ? (
        <WorkshopJobList
          jobs={list}
          organisationId={organisationId}
          onOpen={onOpen}
          picked={picked}
          pickedKind={pickedKind}
          canBatch={canEdit && filter.state === "open"}
          sendableTo={sendableTo}
          onToggle={toggle}
        />
      ) : null}
      {canEdit && pickedKind && !mixed ? (
        <>
          <div className={styles.reviewBar}>
            <strong role="status">{pickedJobs.length} selected for {BATCH_WORDS[pickedKind].toLowerCase()}</strong>
            <Button aria-haspopup="dialog" onClick={() => review.current?.showModal()}>Review batch</Button>
          </div>
          <dialog ref={review} className={styles.reviewDialog} aria-label="Review batch">
            <div className={styles.reviewHeading}>
              <strong>{pickedJobs.length} selected</strong>
              <Button variant="secondary" onClick={() => review.current?.close()}>Back to jobs</Button>
            </div>
            <div className={styles.batchSelection}>
              {pickedJobs.map((job) => (
                <button key={job.id} type="button" onClick={() => toggle(job)} aria-label={`Deselect ${jobTitle(job)}`}>
                  {jobTitle(job)} ×
                </button>
              ))}
            </div>
            <SendBatch key={pickedKind}
              organisationId={organisationId}
              kind={pickedKind}
              jobs={pickedJobs}
              onCancel={() => setPicked([])}
              onSent={() => {
                setPicked([]);
                jobs.reload();
              }}
            />
          </dialog>
        </>
      ) : null}
    </div>
  );
}

// The job panel -------------------------------------------------------------------------------

function JobDrawer({ organisationId, jobId, canEdit, onClose, onChanged }: { organisationId: string; jobId: string; canEdit: boolean; onClose: () => void; onChanged: () => void }) {
  const detail = useApiData<JobDetail>(`/api/workshop/jobs/${jobId}`, { organisationId });
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const job = detail.data;
  return (
    <>
      <div className={styles.scrim} onClick={onClose} aria-hidden="true" />
      <aside className={styles.drawer} role="dialog" aria-modal="true" aria-label={job ? jobTitle(job) : "Job"}>
        <div className={styles.drawerHead}>
          <div>
            <h2 className={styles.drawerTitle}>{job ? ([job.orderName, job.contactName].filter(Boolean).join(" · ") || "Job") : "…"}</h2>
            <div className={styles.muted}>{job ? job.description : ""}</div>
          </div>
          <button type="button" className={styles.closeJob} aria-label="Close job" onClick={onClose}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className={styles.drawerBody}>
          <JobCard detail={detail} key={jobId} organisationId={organisationId} jobId={jobId} canEdit={canEdit} onChanged={onChanged} />
        </div>
      </aside>
    </>
  );
}

function JobCard({ organisationId, jobId, canEdit, onChanged, detail }: { organisationId: string; jobId: string; canEdit: boolean; onChanged: () => void; detail: ReturnType<typeof useApiData<JobDetail>> }) {
  const [on, setOn] = useState(todayInBrowser());
  const [unknownDay, setUnknownDay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [again, setAgain] = useState<{ kind: BatchKind; why: string } | null>(null);
  const job = detail.data;
  // WKR1: a piece that has been to casting (or plating) goes again from here, as a batch of one sent today.
  const makeAgain = async () => {
    if (!again) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/workshop/batches", { method: "POST", body: { organisationId, kind: again.kind, jobIds: [jobId], remakes: [{ jobId, reason: again.why.trim() }], idempotencyKey: newIdempotencyKey() } });
      setAgain(null);
      detail.reload();
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const act = async (path: string, body: Record<string, unknown>, method: "POST" | "PATCH" = "POST") => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/workshop/jobs/${jobId}${path}`, { method, body: { organisationId, ...body } });
      detail.reload();
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  if (detail.error) return <Notice tone="error">{detail.error}</Notice>;
  if (!job) return <p role="status">Loading job…</p>;
  const recordable = (stage: Stage): stage is RecordedStage => (RECORDED_STAGES as readonly string[]).includes(stage);
  // An impression for a piece that uses a kit is recorded on the kit, so every piece using it follows.
  const onKit = (stage: Stage) => job.kind === "piece" && job.kit !== null && (stage === "kit_sent" || stage === "impression_received");
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {job.kit ? <p>{`Uses the kit on ${jobTitle(job.kit)}.`}</p> : null}
      {job.kind === "kit" && job.piecesUsingKit > 0 ? <p>{`${job.piecesUsingKit} piece${job.piecesUsingKit === 1 ? " uses" : "s use"} this kit.`}</p> : null}
      {job.invoiceNumber ? <p>{`Invoice ${job.invoiceNumber}`}</p> : null}
      {job.check ? <Notice tone="info">{job.check}</Notice> : null}
      {job.kitInLine ? <p>Its kit is in the same order line: the shop marking the line sent means the kit went.</p> : null}
      {job.purpose ? <p><Badge tone="neutral">{JOB_PURPOSE_WORDS[job.purpose]}</Badge> Not an order.</p> : null}
      {job.remadeOn ? <p>{`Being made again: sent for ${job.remadeKind === "plating" ? "replating" : "recasting"} on ${formatDate(job.remadeOn)}. Its earlier goes are under the batches below.`}</p> : null}
      {job.rush ? <p><Badge tone="blue">Rush</Badge>{job.rushMarked ? "" : " From the order's tag in the shop."}</p> : null}
      {job.dueOn ? <p>{job.dueFrom === "promised" ? `Promised by ${formatDate(job.dueOn)}` : `Due by ${formatDate(job.dueOn)}, from the usual turnaround`}</p> : null}
      {job.note ? <p>{job.note}</p> : null}
      {job.status === "removed" ? <Notice tone="info">{`Removed: ${job.removedReason ?? ""}`}</Notice> : null}
      <section className={styles.progressBox} aria-label="Job progress">
        <div className={styles.progressTitle}>
          <h3>Progress</h3>
          <span>{job.stages.filter((step) => step.on).length} of {job.stages.length} complete</span>
        </div>
        <ol className={styles.steps}>
          {job.stages.map((entry) => (
            <li key={entry.stage} className={`${styles.step} ${entry.on ? "" : styles.stepTodo}`}>
              <span className={`${styles.dot} ${entry.on ? styles.dotDone : entry.stage === job.waitingOn && job.state === "open" ? styles.dotNext : ""}`} aria-hidden="true" />
              <span>
                <span className={styles.stepName}>{STAGE_WORDS[entry.stage]}</span>{" "}
                <span className={styles.stepWhen}>{entry.on ? (entry.dateUnknown ? `date unknown (by ${formatDate(entry.on)})` : `${formatDate(entry.on)}${entry.how === "recorded" ? ", recorded" : ""}`) : entry.stage === job.waitingOn && job.state === "open" ? "Next" : ""}</span>
              </span>
              {canEdit && job.status === "active" && recordable(entry.stage) && !onKit(entry.stage) ? (
                entry.how === "recorded" ? (
                  <Button size="small" variant="secondary" disabled={busy} onClick={() => act("/undo-stage", { stage: entry.stage })}>
                    Undo
                  </Button>
                ) : entry.stage === job.waitingOn || entry.on ? (
                  <Button size="small" variant={entry.stage === job.waitingOn ? "primary" : "secondary"} disabled={busy} onClick={() => act("/stage", unknownDay ? { stage: entry.stage, dateUnknown: true } : { stage: entry.stage, on })}>
                    {entry.on ? "Edit date" : "Record"}
                  </Button>
                ) : (
                  <span />
                )
              ) : (
                <span />
              )}
            </li>
          ))}
        </ol>
        {canEdit && job.status === "active" && job.stages.some(({ stage, how, on: day }) => recordable(stage) && !onKit(stage) && how !== "recorded" && (day || stage === job.waitingOn)) ? (
          <details className={styles.stageDate}>
            <summary>Stage date <span>{unknownDay ? "Unknown" : on === todayInBrowser() ? "Today" : on ? formatDate(on) : "Choose date"}</span></summary>
            <DateInput aria-label="Stage date" value={on} disabled={unknownDay} onChange={(event) => setOn(event.target.value)} />
            <label className={styles.checkRow}>
              <input type="checkbox" checked={unknownDay} onChange={(event) => setUnknownDay(event.target.checked)} />
              Date unknown
            </label>
          </details>
        ) : null}
      </section>
      <div className={styles.jobFiles}>
        <RecordExtrasPanel organisationId={organisationId} recordType="workshop_job" recordId={job.id} onFilesChanged={onChanged} />
      </div>
      {canEdit && job.status === "active" ? (
        <details className={styles.jobOptions}>
          <summary>Job details <span>{job.metal || (job.kind === "kit" ? "Impression kit" : "Metal, finish & dates")}</span></summary>
          <div className={styles.editFields}>
            <Field label="Metal">
              <input defaultValue={job.metal ?? ""} maxLength={60} onBlur={(event) => (event.target.value.trim() !== (job.metal ?? "") ? act("", { metal: event.target.value.trim() === "" ? null : event.target.value.trim() }, "PATCH") : undefined)} />
            </Field>
            {job.kind === "piece" ? (
              <Field label="Plated">
                <select value={job.plated ? "yes" : "no"} disabled={busy} onChange={(event) => act("", { plated: event.target.value === "yes" }, "PATCH")}>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </Field>
            ) : null}
            <Field label="Promised by" hint="Blank uses the usual turnaround.">
              <DateInput value={job.promisedOn ?? ""} onChange={(event) => act("", { promisedOn: event.target.value === "" ? null : event.target.value }, "PATCH")} />
            </Field>
            {job.kind === "piece" ? (
              <>
                <Field label="Sides" hint="For the casting note.">
                  <select value={job.sides ?? ""} disabled={busy} onChange={(event) => act("", { sides: event.target.value === "" ? null : event.target.value }, "PATCH")}>
                    <option value="">Not said</option>
                    <option value="single">Single-sided</option>
                    <option value="double">Double-sided</option>
                  </select>
                </Field>
                <Field label="Distinguishing features" hint="What tells this wax from the others.">
                  <input defaultValue={job.features ?? ""} maxLength={500} onBlur={(event) => (event.target.value.trim() !== (job.features ?? "") ? act("", { features: event.target.value.trim() === "" ? null : event.target.value.trim() }, "PATCH") : undefined)} />
                </Field>
                <Field label="To finish" hint="Stones, stamps, sizes.">
                  <input defaultValue={job.finishNote ?? ""} maxLength={500} onBlur={(event) => (event.target.value.trim() !== (job.finishNote ?? "") ? act("", { finishNote: event.target.value.trim() === "" ? null : event.target.value.trim() }, "PATCH") : undefined)} />
                </Field>
                {(
                  [
                    ["stones", "Stones set"],
                    ["stamps", "Stamps"],
                    ["engravings", "Engravings"],
                  ] as const
                ).map(([field, label]) => (
                  <Field key={field} label={label} hint="Charged on top.">
                    <input
                      inputMode="numeric"
                      size={4}
                      defaultValue={String(job[field])}
                      onBlur={(event) => (event.target.value.trim() !== String(job[field]) && /^\d{1,2}$/.test(event.target.value.trim()) ? act("", { [field]: Number(event.target.value.trim()) }, "PATCH") : undefined)}
                    />
                  </Field>
                ))}
              </>
            ) : null}
            <label className={styles.checkRow}>
              <input type="checkbox" checked={job.rushMarked} disabled={busy} onChange={(event) => act("", { rush: event.target.checked }, "PATCH")} />
              Rush order
            </label>
          </div>
        </details>
      ) : null}
      {canEdit && job.status === "active" && job.kind === "piece" && job.state !== "cancelled" && job.stages.some((entry) => entry.stage === "sent_to_casting" && entry.on) ? (
        again ? (
          <div className={ui.row}>
            <Field label="Make again">
              <select value={again.kind} onChange={(event) => setAgain({ ...again, kind: event.target.value as BatchKind })}>
                <option value="casting">Recast</option>
                {job.plated ? <option value="plating">Replate</option> : null}
              </select>
            </Field>
            <Field label="Why" hint="Goes on its last batch, so the history is kept.">
              <input value={again.why} maxLength={500} onChange={(event) => setAgain({ ...again, why: event.target.value })} />
            </Field>
            <Button size="small" disabled={busy || again.why.trim() === ""} onClick={makeAgain}>
              Send it again today
            </Button>
            <Button size="small" variant="secondary" onClick={() => setAgain(null)}>
              Cancel
            </Button>
          </div>
        ) : (
          <div>
            <Button size="small" variant="secondary" onClick={() => setAgain({ kind: "casting", why: "" })}>
              Make again (recast or replate)
            </Button>
          </div>
        )
      ) : null}
      {job.batches.length > 0 ? (
        <div className={ui.tableWrap}>
        <table className={`${ui.table} ${ui.stackOnPhone}`}>
          <thead>
            <tr>
              <th>Batch</th>
              <th>Sent</th>
              <th>Back</th>
              <th>Weight</th>
            </tr>
          </thead>
          <tbody>
            {job.batches.map((line) => (
              <tr key={line.batchId}>
                <td data-label="Batch">{BATCH_WORDS[line.kind]}</td>
                <td data-label="Sent">{formatDate(line.sentOn)}</td>
                <td data-label="Back">{backWords(line)}</td>
                <td data-label="Weight">{line.weightGrams ? `${line.weightGrams} g${line.weightSource === "photo" ? " (read from a photo)" : ""}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      ) : null}
      {job.costs.length > 0 ? (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackOnPhone}`}>
            <thead>
              <tr>
                <th>Cost</th>
                <th>Bill</th>
                <th>Amount</th>
                <th>Where it is</th>
              </tr>
            </thead>
            <tbody>
              {job.costs.map((cost) => (
                <tr key={cost.splitId}>
                  <td data-label="Cost">{cost.description}</td>
                  <td data-label="Bill">{`${cost.contactName} ${cost.supplierInvoiceNumber}, ${formatDate(cost.billDate)}`}</td>
                  <td data-label="Amount">
                    <Money value={cost.amount} />
                  </td>
                  <td data-label="Where it is">{cost.movedOn ? `Cost of sales since ${formatDate(cost.movedOn)}` : "Work in progress"}</td>
                </tr>
              ))}
              <tr>
                <td data-label="Cost">Total</td>
                <td data-label="Bill" />
                <td data-label="Amount">
                  <Money value={job.costTotal} />
                </td>
                <td data-label="Where it is" />
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}
      {canEdit && job.status === "active" ? (
        reason === null ? (
          <div>
            <button type="button" className={styles.removeJob} onClick={() => setReason("")}>
              Remove this job
            </button>
          </div>
        ) : (
          <div className={ui.row}>
            <Field label="Why it's being removed">
              <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
            </Field>
            <Button size="small" variant="danger" disabled={busy || reason.trim() === ""} onClick={() => act("/remove", { reason: reason.trim() })}>
              Remove
            </Button>
            <Button size="small" variant="secondary" onClick={() => setReason(null)}>
              Keep it
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}

function AddJob({ organisationId, onDone }: { organisationId: string; onDone: (id: string | null) => void }) {
  const [form, setForm] = useState({ description: "", metal: "", kind: "piece", plated: "no", promisedOn: "", purpose: "" });
  const [key] = useState(() => newIdempotencyKey("workshop-job"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await api<{ job: Job }>("/api/workshop/jobs", {
        method: "POST",
        body: { organisationId, kind: form.kind, description: form.description.trim(), metal: form.kind === "piece" ? form.metal.trim() || undefined : undefined, plated: form.kind === "piece" && form.plated === "yes", promisedOn: form.promisedOn || undefined, purpose: form.purpose || undefined, idempotencyKey: key },
      });
      onDone(saved.job.id);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={`${ui.stack} ${styles.panel}`}>
      <h2 className={styles.panelTitle}>New job</h2>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field label="Job description" hint="Shop orders appear automatically.">
        <input value={form.description} maxLength={500} onChange={(event) => setForm({ ...form, description: event.target.value })} />
      </Field>
      <div className={styles.newJobFields}>
        <Field label="Job type">
          <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
            <option value="piece">A piece to make</option>
            <option value="kit">A kit</option>
          </select>
        </Field>
        {form.kind === "piece" ? <>
        <Field label="Metal">
          <input value={form.metal} maxLength={60} onChange={(event) => setForm({ ...form, metal: event.target.value })} />
        </Field>
        <Field label="Plated">
          <select value={form.plated} onChange={(event) => setForm({ ...form, plated: event.target.value })}>
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </select>
        </Field>
        </> : null}
        <Field label="Promised by">
          <DateInput value={form.promisedOn} onChange={(event) => setForm({ ...form, promisedOn: event.target.value })} />
        </Field>
        <Field label="Purpose">
          <select value={form.purpose} onChange={(event) => setForm({ ...form, purpose: event.target.value })}>
            <option value="">An order</option>
            {JOB_PURPOSES.map((purpose) => (
              <option key={purpose} value={purpose}>
                {JOB_PURPOSE_WORDS[purpose]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className={ui.row}>
        <Button size="small" disabled={busy || form.description.trim() === ""} onClick={save}>
          Add the job
        </Button>
        <Button size="small" variant="secondary" onClick={() => onDone(null)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function SendBatch({ organisationId, kind, jobs, onCancel, onSent }: { organisationId: string; kind: BatchKind; jobs: Job[]; onCancel: () => void; onSent: () => void }) {
  const [sentOn, setSentOn] = useState(todayInBrowser());
  const [finish, setFinish] = useState("");
  const [etaOn, setEtaOn] = useState("");
  const [draftFor, setDraftFor] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [cantGo, setCantGo] = useState<string[]>([]);
  const [key] = useState(() => newIdempotencyKey("workshop-batch"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const jobIds = jobs.map((job) => job.id);
  const changed = draftFor !== null && draftFor !== jobIds.join(",");
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const draft = () =>
    run(async () => {
      const drafted = await api<{ note: string; cantGo: string[] }>("/api/workshop/batches/draft-note", { method: "POST", body: { organisationId, kind, jobIds } });
      setNote(drafted.note);
      setDraftFor(jobIds.join(","));
      setCantGo(drafted.cantGo);
    });
  const send = () =>
    run(async () => {
      await api("/api/workshop/batches", { method: "POST", body: { organisationId, kind, jobIds, sentOn, note: note ?? undefined, finish: finish || undefined, etaOn: etaOn || undefined, idempotencyKey: key } });
      onSent();
    });
  return (
    <Card title={`${BATCH_WORDS[kind]} batch`} description="Check the selected pieces and dates before marking them sent.">
      <div className={ui.stack}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {cantGo.length > 0 ? <Notice tone="info">{cantGo.join(" ")}</Notice> : null}
        {changed ? <Notice tone="info">The selection changed. Draft the note again to match the selected pieces. This replaces your edits.</Notice> : null}
        <div className={styles.batchFields}>
          <Field label="Day sent">
            <DateInput value={sentOn} onChange={(event) => setSentOn(event.target.value)} />
          </Field>
          {kind === "casting" ? (
            <Field label="Finish">
              <select value={finish} onChange={(event) => setFinish(event.target.value)}>
                <option value="">Not said</option>
                {BATCH_FINISHES.map((entry) => (
                  <option key={entry} value={entry}>
                    {BATCH_FINISH_WORDS[entry]}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Field label="Due back" hint="When they say it'll be ready.">
            <DateInput value={etaOn} onChange={(event) => setEtaOn(event.target.value)} />
          </Field>
        </div>
        {note !== null ? (
          <Field label="Note to go with it">
            <textarea value={note} rows={Math.min(16, note.split("\n").length + 2)} maxLength={4000} onChange={(event) => setNote(event.target.value)} />
          </Field>
        ) : null}
        <div className={styles.batchActions}>
          <Button size="small" variant="secondary" disabled={busy} onClick={draft}>
            {note === null ? "Draft the note" : "Draft it again"}
          </Button>
          <Button size="small" disabled={busy || changed} onClick={send}>
            Save as sent
          </Button>
          <Button size="small" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Batches({ organisationId, canEdit, initialBatch, onJobs }: { organisationId: string; canEdit: boolean; initialBatch: string | null; onJobs: () => void }) {
  const batches = useApiData<{ batches: Batch[] }>("/api/workshop/batches", { organisationId });
  const [open, setOpen] = useState<string | null>(initialBatch);
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const batchesList = batches.data?.batches ?? [];
  const list = batchesList.filter((batch) =>
    (status === "all" || (status === "back" ? batch.allBack : !batch.allBack)) &&
    [batch.contactName, BATCH_WORDS[batch.kind], batch.sentOn, formatDate(batch.sentOn), batch.finish ? BATCH_FINISH_WORDS[batch.finish] : ""].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  const first = list.find((batch) => batch.id === initialBatch);
  const visible = first ? [first, ...list.filter((batch) => batch.id !== first.id)] : list;
  return (
    <Card title="Casting & plating" actions={canEdit ? <Button size="small" onClick={onJobs}>Select jobs for a batch</Button> : undefined}>
      <div className={ui.stack}>
        <div className={styles.findRow}>
          <input type="search" aria-label="Search batches" placeholder="Supplier, process or date" value={query} onChange={(event) => setQuery(event.target.value)} />
          <select aria-label="Return status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All batches</option>
            <option value="away">Still away</option>
            <option value="back">All back</option>
          </select>
        </div>
        {batches.error ? <Notice tone="error">{batches.error}</Notice> : null}
        {batches.data && list.length === 0 ? <Empty picture="inspect">{batchesList.length ? "No matching batches." : "No batches yet. Select pieces in Jobs to send them together."}</Empty> : null}
        {visible.map((batch) => (
          <div key={batch.id} className={styles.batchRow}>
            <button type="button" className={styles.batchHead} aria-expanded={open === batch.id} onClick={() => setOpen(open === batch.id ? null : batch.id)}>
              <span>
                <strong>{BATCH_WORDS[batch.kind]} · {formatDate(batch.sentOn)}</strong>
                <span className={styles.muted}>{[batch.contactName, batch.finish ? BATCH_FINISH_WORDS[batch.finish] : "", batch.etaOn && !batch.allBack ? "Due " + formatDate(batch.etaOn) : ""].filter(Boolean).join(" · ")}</span>
              </span>
              <Badge tone={batch.allBack ? "green" : "amber"}>{batch.allBack ? "All back" : `${batch.back} of ${batch.pieces} back`}</Badge>
            </button>
            {open === batch.id ? <BatchCard organisationId={organisationId} batchId={batch.id} canEdit={canEdit} onChanged={batches.reload} /> : null}
          </div>
        ))}
        <ToPay organisationId={organisationId} />
      </div>
    </Card>
  );
}

/** WKE3: what's owed on bills split across batches, and the estimate for batches with no bill yet. */
function ToPay({ organisationId }: { organisationId: string }) {
  const toPay = useApiData<StillToPay>("/api/workshop/to-pay", { organisationId });
  const data = toPay.data;
  if (!data || (Number(data.owing) === 0 && Number(data.estimated) === 0 && data.notes.length === 0)) return null;
  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <h3>Still to pay</h3>
        <span className={styles.muted}>Before GST for estimates; bills as billed</span>
      </div>
      <ul className={styles.rows}>
        {data.suppliers.map((supplier) => (
          <li key={supplier.contactId ?? "none"} className={styles.row}>
            <span>{supplier.contactName ?? "No supplier named"}</span>
            <span>
              {Number(supplier.owing) > 0 ? <>Owed on bills <Money value={supplier.owing} /> </> : null}
              {Number(supplier.estimated) > 0 ? <>Not billed yet, about <Money value={supplier.estimated} /></> : null}
            </span>
          </li>
        ))}
        {data.byRate.map((rate) => (
          <li key={rate.label} className={styles.row}>
            <span className={styles.muted}>{rate.label}</span>
            <span className={styles.muted}>about <Money value={rate.amount} /></span>
          </li>
        ))}
      </ul>
      {data.notes.length > 0 ? <p className={styles.muted}>{data.notes.join(" ")}</p> : null}
    </div>
  );
}

type Receiving = Record<string, { outcome: "" | "back" | "redo"; weightGrams: string; note: string }>;

function BatchCard({ organisationId, batchId, canEdit, onChanged }: { organisationId: string; batchId: string; canEdit: boolean; onChanged: () => void }) {
  const detail = useApiData<BatchDetail>(`/api/workshop/batches/${batchId}`, { organisationId });
  const [receivedOn, setReceivedOn] = useState(todayInBrowser());
  const [rows, setRows] = useState<Receiving>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const batch = detail.data;
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      detail.reload();
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  if (detail.error) return <Notice tone="error">{detail.error}</Notice>;
  if (!batch) return <p role="status">Loading batch…</p>;
  const row = (jobId: string) => rows[jobId] ?? { outcome: "", weightGrams: "", note: "" };
  const set = (jobId: string, change: Partial<Receiving[string]>) => setRows({ ...rows, [jobId]: { ...row(jobId), ...change } });
  const items = batch.items
    .map((item) => ({ item, entry: row(item.jobId) }))
    .filter(({ entry }) => entry.outcome !== "" || entry.weightGrams.trim() !== "")
    .map(({ item, entry }) => ({
      jobId: item.jobId,
      outcome: entry.outcome === "" ? undefined : entry.outcome,
      note: entry.note.trim() || undefined,
      weightGrams: entry.weightGrams.trim() || undefined,
      weightSource: entry.weightGrams.trim() ? "typed" : undefined,
    }));
  const save = () =>
    run(async () => {
      await api(`/api/workshop/batches/${batchId}/receive`, { method: "POST", body: { organisationId, receivedOn, items } });
      setRows({});
    });
  const editable = canEdit && batch.status === "active";
  const change = (body: Record<string, unknown>) => run(() => api(`/api/workshop/batches/${batchId}`, { method: "PATCH", body: { organisationId, ...body } }));
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {batch.status === "removed" ? <Notice tone="info">{`Removed: ${batch.removedReason ?? ""}`}</Notice> : null}
      <div className={ui.row}>
        <Field label="Due back" hint="When they say it'll be ready.">
          <DateInput value={batch.etaOn ?? ""} disabled={!editable || busy} onChange={(event) => change({ etaOn: event.target.value === "" ? null : event.target.value })} />
        </Field>
        {batch.kind === "casting" ? (
          <Field label="Finish">
            <select value={batch.finish ?? ""} disabled={!editable || busy} onChange={(event) => change({ finish: event.target.value === "" ? null : event.target.value })}>
              <option value="">Not said</option>
              {BATCH_FINISHES.map((entry) => (
                <option key={entry} value={entry}>
                  {BATCH_FINISH_WORDS[entry]}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <div>
          <a className={styles.printLink} href={`/operations/workshop/batches/${batchId}/note`} target="_blank" rel="noreferrer">
            Print the note
          </a>
        </div>
      </div>
      {editable ? (
        <div className={ui.row}>
          <Field label="Your own line on the note" hint="Goes at the top.">
            <input defaultValue={batch.greeting ?? ""} maxLength={1000} onBlur={(event) => (event.target.value.trim() !== (batch.greeting ?? "") ? change({ greeting: event.target.value.trim() === "" ? null : event.target.value.trim() }) : undefined)} />
          </Field>
          <Field label="Nothing more to pay" hint="Why, when no bill is to come: it leaves Still to pay.">
            <input defaultValue={batch.settledNote ?? ""} maxLength={500} onBlur={(event) => (event.target.value.trim() !== (batch.settledNote ?? "") ? change({ settledNote: event.target.value.trim() === "" ? null : event.target.value.trim() }) : undefined)} />
          </Field>
          <Field label="Watch for mix-ups" hint="Pieces easily mistaken for each other.">
            <input defaultValue={batch.mixups ?? ""} maxLength={2000} onBlur={(event) => (event.target.value.trim() !== (batch.mixups ?? "") ? change({ mixups: event.target.value.trim() === "" ? null : event.target.value.trim() }) : undefined)} />
          </Field>
        </div>
      ) : null}
      <p className={styles.muted}>
        {batch.money.bills.length > 0 ? (
          <>
            Billed <Money value={batch.money.billed} /> before GST ({batch.money.bills.map((bill) => `${bill.supplierInvoiceNumber || "bill"}${bill.paid ? ", paid" : ", to pay"}`).join("; ")}).
            {Number(batch.money.owing) > 0 ? <> Owed on those bills: <Money value={batch.money.owing} />.</> : null}
          </>
        ) : batch.settledNote !== null ? (
          `Nothing more to pay: ${batch.settledNote}`
        ) : batch.money.estimate.total !== null ? (
          <>
            No bill yet. About <Money value={batch.money.estimate.total} /> before GST from the usual rates ({batch.money.estimate.lines.map((line) => `${line.label} ${line.amount}`).join("; ")}). {batch.money.estimate.missing.join(" ")}
          </>
        ) : (
          "No bill yet, and no usual rate covers this batch (Workshop set-up)."
        )}
      </p>
      {batch.note ? <details className={styles.fold}><summary>Batch note</summary><pre>{batch.note}</pre></details> : null}
      <div className={ui.tableWrap}>
      <table className={`${ui.table} ${ui.stackOnPhone}`}>
        <thead>
          <tr>
            <th>#</th>
            <th>Piece</th>
            <th>Metal</th>
            <th>Back</th>
            <th>Weight (g)</th>
            {editable ? <th>Record</th> : null}
          </tr>
        </thead>
        <tbody>
          {batch.items.map((item) => (
            <tr key={item.jobId}>
              <td data-label="#">{item.position}</td>
              <td data-label="Piece">{`${jobTitle(item)}${item.contactName ? ` · ${item.contactName}` : ""}`}</td>
              <td data-label="Metal">{item.metal ?? "—"}</td>
              <td data-label="Back">{backWords(item)}</td>
              <td data-label="Weight (g)">{item.weightGrams ? `${item.weightGrams}${item.weightSource === "photo" ? " (from a photo)" : ""}` : "—"}</td>
              {editable ? (
                <td data-label="Record">
                  <div className={ui.row}>
                    {item.receivedOn && !item.receivedWhenSent ? null : (
                      <select aria-label={`How ${jobTitle(item)} came back`} value={row(item.jobId).outcome} onChange={(event) => set(item.jobId, { outcome: event.target.value as Receiving[string]["outcome"] })}>
                        <option value="">{item.receivedWhenSent ? "Day not known" : "Still away"}</option>
                        <option value="back">Back, right</option>
                        <option value="redo">Back, to redo</option>
                      </select>
                    )}
                    <input aria-label={`Weight of ${jobTitle(item)} in grams`} inputMode="decimal" placeholder="grams" size={7} value={row(item.jobId).weightGrams} onChange={(event) => set(item.jobId, { weightGrams: event.target.value })} />
                    {row(item.jobId).outcome === "redo" ? <input aria-label={`Why ${jobTitle(item)} has to be redone`} placeholder="why" maxLength={500} value={row(item.jobId).note} onChange={(event) => set(item.jobId, { note: event.target.value })} /> : null}
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {editable ? (
        <div className={ui.row}>
          <Field label="Return date">
            <DateInput value={receivedOn} onChange={(event) => setReceivedOn(event.target.value)} />
          </Field>
          <Button size="small" disabled={busy || items.length === 0} onClick={save}>
            {items.length ? `Save changes (${items.length})` : "Save changes"}
          </Button>
          {batch.back === 0 ? (
            reason === null ? (
              <Button size="small" variant="secondary" onClick={() => setReason("")}>
                Remove this batch
              </Button>
            ) : (
              <>
                <input aria-label="Why the batch is being removed" placeholder="why" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
                <Button size="small" variant="danger" disabled={busy || reason.trim() === ""} onClick={() => run(() => api(`/api/workshop/batches/${batchId}/remove`, { method: "POST", body: { organisationId, reason: reason.trim() } }))}>
                  Remove
                </Button>
              </>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** WKE1: what a caster or plater usually charges, for a batch's estimate before its bill arrives. */
function RatesCard({ organisationId, canAdmin }: { organisationId: string; canAdmin: boolean }) {
  const rates = useApiData<{ rates: Rate[] }>("/api/workshop/rates", { organisationId });
  const blank = { label: "", batchKind: "casting", finish: "", metal: "", basis: "piece", amount: "" };
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      rates.reload();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const list = rates.data?.rates ?? [];
  return (
    <Card title="Usual rates" description="What your caster or plater usually charges, before GST. A batch shows an estimate from these until its bill arrives; nothing is posted from them.">
      <div className={ui.stack}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {rates.error ? <Notice tone="error">{rates.error}</Notice> : null}
        {list.length > 0 ? (
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>For</th>
                  <th>Batch</th>
                  <th>Finish</th>
                  <th>Metal</th>
                  <th>Charged</th>
                  {canAdmin ? <th /> : null}
                </tr>
              </thead>
              <tbody>
                {list.map((rate) => (
                  <tr key={rate.id}>
                    <td data-label="For">{rate.label}</td>
                    <td data-label="Batch">{BATCH_WORDS[rate.batchKind]}</td>
                    <td data-label="Finish">{rate.finish ? BATCH_FINISH_WORDS[rate.finish] : "Any"}</td>
                    <td data-label="Metal">{rate.metal ?? "Any"}</td>
                    <td data-label="Charged">
                      <Money value={rate.amount} /> {RATE_BASIS_WORDS[rate.basis].toLowerCase()}
                    </td>
                    {canAdmin ? (
                      <td data-label="">
                        <Button size="small" variant="secondary" disabled={busy} onClick={() => run(() => api("/api/workshop/rates/remove", { method: "POST", body: { organisationId, rateId: rate.id } }))}>
                          Take off
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {canAdmin ? (
          <div className={ui.row}>
            <Field label="What it's for">
              <input value={form.label} maxLength={100} placeholder="Sterling cast only" onChange={(event) => setForm({ ...form, label: event.target.value })} />
            </Field>
            <Field label="Batch">
              <select value={form.batchKind} onChange={(event) => setForm({ ...form, batchKind: event.target.value, finish: event.target.value === "casting" ? form.finish : "" })}>
                <option value="casting">Casting</option>
                <option value="plating">Plating</option>
              </select>
            </Field>
            {form.batchKind === "casting" ? (
              <Field label="Finish">
                <select value={form.finish} onChange={(event) => setForm({ ...form, finish: event.target.value })}>
                  <option value="">Any</option>
                  {BATCH_FINISHES.map((entry) => (
                    <option key={entry} value={entry}>
                      {BATCH_FINISH_WORDS[entry]}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field label="Metal" hint="As the jobs have it; empty for any.">
              <input value={form.metal} maxLength={60} placeholder="Sterling silver" onChange={(event) => setForm({ ...form, metal: event.target.value })} />
            </Field>
            <Field label="Charged">
              <select value={form.basis} onChange={(event) => setForm({ ...form, basis: event.target.value })}>
                {RATE_BASES.map((basis) => (
                  <option key={basis} value={basis}>
                    {RATE_BASIS_WORDS[basis]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount, before GST">
              <input inputMode="decimal" value={form.amount} size={8} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
            </Field>
            <Button
              size="small"
              disabled={busy || form.label.trim() === "" || form.amount.trim() === ""}
              onClick={() =>
                run(async () => {
                  await api("/api/workshop/rates", { method: "POST", body: { organisationId, label: form.label, batchKind: form.batchKind, finish: form.finish || null, metal: form.metal.trim() || null, basis: form.basis, amount: form.amount.trim() } });
                  setForm(blank);
                })
              }
            >
              Add the rate
            </Button>
          </div>
        ) : (
          <p>An admin can change these.</p>
        )}
      </div>
    </Card>
  );
}

function SetUp({ organisationId, canEdit, canAdmin, settings, onChanged }: { organisationId: string; canEdit: boolean; canAdmin: boolean; settings: WorkshopSettings; onChanged: () => void }) {
  const [productSearch, setProductSearch] = useState("");
  const products = useApiData<{ products: JobProduct[] }>("/api/workshop/products", { organisationId });
  const accounts = useAccounts(organisationId);
  const [wipCode, setWipCode] = useState(settings.costing?.wip.code ?? "");
  const [costCode, setCostCode] = useState(settings.costing?.cost.code ?? "");
  const [turnaround, setTurnaround] = useState({
    pieceWeeks: String(settings.turnaround.pieceWeeks ?? ""),
    platedExtraWeeks: String(settings.turnaround.platedExtraWeeks ?? ""),
    kitWorkingDays: String(settings.turnaround.kitWorkingDays ?? ""),
  });
  const [castingNote, setCastingNote] = useState(settings.castingNote ?? "");
  const [platingNote, setPlatingNote] = useState(settings.platingNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setSaid(null);
    try {
      await work();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const setKind = (productKey: string, kind: string) =>
    run(async () => {
      const result = await api<{ jobsRemoved: number; jobsChanged: number; jobsMade: number }>("/api/workshop/products", { method: "POST", body: { organisationId, productKey, kind } });
      setSaid(`Saved: ${result.jobsMade} job${result.jobsMade === 1 ? "" : "s"} made, ${result.jobsChanged} changed, ${result.jobsRemoved} removed.`);
      products.reload();
    });
  const saveNotes = () =>
    run(async () => {
      await api("/api/workshop/settings", { method: "PATCH", body: { organisationId, castingNote: castingNote.trim() === "" ? null : castingNote, platingNote: platingNote.trim() === "" ? null : platingNote } });
      setSaid("Saved.");
      onChanged();
    });
  const saveTurnaround = () =>
    run(async () => {
      const count = (value: string) => (value.trim() === "" ? null : value.trim());
      await api("/api/workshop/settings", { method: "PATCH", body: { organisationId, pieceWeeks: count(turnaround.pieceWeeks), platedExtraWeeks: count(turnaround.platedExtraWeeks), kitWorkingDays: count(turnaround.kitWorkingDays) } });
      setSaid("Saved.");
      onChanged();
    });
  const saveAccounts = () =>
    run(async () => {
      await api("/api/workshop/settings", { method: "PATCH", body: { organisationId, wipAccountCode: wipCode === "" ? null : wipCode, costAccountCode: costCode === "" ? null : costCode } });
      setSaid("Saved.");
      onChanged();
    });
  const list = products.data?.products ?? [];
  const filteredProducts = list.filter((product) => product.productKey.toLowerCase().includes(productSearch.trim().toLowerCase()));
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {said ? <Notice tone="success">{said}</Notice> : null}
      <details className={styles.fold}>
        <summary>Turnaround times</summary>
        <Card title="Usual turnaround" description="How long you tell customers a job takes. Each job gets a due day from it, and the board turns a job red once that day has passed. A day promised on a job itself is used instead. Leave empty for no due days.">
          <div className={ui.stack}>
            <div className={ui.row}>
              <Field label="Weeks to make a piece" hint="From the day its impression arrives.">
                <input inputMode="numeric" value={turnaround.pieceWeeks} disabled={!canAdmin} onChange={(event) => setTurnaround({ ...turnaround, pieceWeeks: event.target.value })} />
              </Field>
              <Field label="Weeks more when plated" hint="Added for a plated piece.">
                <input inputMode="numeric" value={turnaround.platedExtraWeeks} disabled={!canAdmin} onChange={(event) => setTurnaround({ ...turnaround, platedExtraWeeks: event.target.value })} />
              </Field>
              <Field label="Working days to send a kit" hint="From the order, Monday to Friday.">
                <input inputMode="numeric" value={turnaround.kitWorkingDays} disabled={!canAdmin} onChange={(event) => setTurnaround({ ...turnaround, kitWorkingDays: event.target.value })} />
              </Field>
            </div>
            {canAdmin ? (
              <div>
                <Button size="small" disabled={busy} onClick={saveTurnaround}>
                  Save the turnaround
                </Button>
              </div>
            ) : (
              <p>An admin can change these.</p>
            )}
          </div>
        </Card>
      </details>
      <details className={styles.fold}>
        <summary>Shop products</summary>
        <Card title="Products" description="Which of the shop's products are pieces to make, which are kits, and which aren't jobs at all (a chain, an add-on). Taken from the name until you choose.">
          <div className={ui.stack}>
            {products.error ? <Notice tone="error">{products.error}</Notice> : null}
            {products.data && list.length === 0 ? <Empty picture="inspect">No order lines have come in from a shop yet.</Empty> : null}
            {list.length > 0 ? <input type="search" aria-label="Find product" placeholder="Find a product" value={productSearch} onChange={(event) => setProductSearch(event.target.value)} /> : null}
            {list.length > 0 && !filteredProducts.length ? <p>No matching products.</p> : null}
            {filteredProducts.length > 0 ? (
              <div className={ui.tableWrap}>
              <table className={`${ui.table} ${ui.stackOnPhone}`}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Order lines</th>
                    <th>Is</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => (
                    <tr key={product.productKey}>
                      <td data-label="Product">{product.productKey}</td>
                      <td data-label="Order lines">{product.lines}</td>
                      <td data-label="Is">
                        {canEdit ? (
                          <select aria-label={`What ${product.productKey} is`} value={product.kind} disabled={busy} onChange={(event) => setKind(product.productKey, event.target.value)}>
                            {PRODUCT_KINDS.map((kind) => (
                              <option key={kind} value={kind}>
                                {PRODUCT_KIND_WORDS[kind]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          PRODUCT_KIND_WORDS[product.kind]
                        )}
                        {product.chosen ? "" : " (from the name)"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            ) : null}
          </div>
        </Card>
      </details>
      <details className={styles.fold}>
        <summary>Order status tags</summary>
        <StatusTags organisationId={organisationId} canEdit={canEdit} />
      </details>
      <details className={styles.fold}>
        <summary>Casting & plating rates</summary>
        <RatesCard organisationId={organisationId} canAdmin={canAdmin} />
      </details>
      <details className={styles.fold}>
        <summary>Batch instructions</summary>
        <Card title="Standing notes" description="What always goes at the top of the note with a casting or plating batch: your name, how you want pieces returned, anything the caster always needs to know.">
          <div className={ui.stack}>
            <Field label="Casting">
              <textarea value={castingNote} rows={4} maxLength={2000} disabled={!canAdmin} onChange={(event) => setCastingNote(event.target.value)} />
            </Field>
            <Field label="Plating">
              <textarea value={platingNote} rows={4} maxLength={2000} disabled={!canAdmin} onChange={(event) => setPlatingNote(event.target.value)} />
            </Field>
            {canAdmin ? (
              <div>
                <Button size="small" disabled={busy} onClick={saveNotes}>
                  Save the notes
                </Button>
              </div>
            ) : (
              <p>An admin can change these.</p>
            )}
          </div>
        </Card>
      </details>
      <details className={styles.fold}>
        <summary>Costing accounts</summary>
        <Card
          title="Costing"
          description="What each job costs sits in a work in progress account until the piece is sent, then moves to cost of sales. Code the caster's and plater's bills to the work in progress account, then put each line on its batch under Costs. Costing is off until both accounts are chosen."
        >
          <div className={ui.stack}>
            <div className={ui.row}>
              <Field label="Work in progress account" hint="An asset account kept for this.">
                {canAdmin ? (
                  <AccountSelect accounts={accounts.data?.accounts ?? []} value={wipCode} onChange={setWipCode} filter={(account) => account.accountClass === "asset"} placeholder="None" />
                ) : (
                  <span>{settings.costing ? `${settings.costing.wip.code} · ${settings.costing.wip.name}` : "Not chosen"}</span>
                )}
              </Field>
              <Field label="Cost of sales account" hint="An expense account.">
                {canAdmin ? (
                  <AccountSelect accounts={accounts.data?.accounts ?? []} value={costCode} onChange={setCostCode} filter={(account) => account.accountClass === "expense"} placeholder="None" />
                ) : (
                  <span>{settings.costing ? `${settings.costing.cost.code} · ${settings.costing.cost.name}` : "Not chosen"}</span>
                )}
              </Field>
            </div>
            {canAdmin ? (
              <div>
                <Button size="small" disabled={busy} onClick={saveAccounts}>
                  Save the accounts
                </Button>
              </div>
            ) : (
              <p>An admin can change these.</p>
            )}
          </div>
        </Card>
      </details>
    </div>
  );
}

function CostsView({ organisationId, canEdit }: { organisationId: string; canEdit: boolean }) {
  const [asAt, setAsAt] = useState(todayInBrowser());
  const costs = useApiData<Costs>("/api/workshop/costs", { organisationId, asAt });
  const batches = useApiData<{ batches: Batch[] }>("/api/workshop/batches", { organisationId });
  const jobs = useApiData<{ jobs: Job[] }>("/api/workshop/jobs", { organisationId, state: "all" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ id: string; reason: string } | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      costs.reload();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  if (costs.error) return <Notice tone="error">{costs.error}</Notice>;
  const data = costs.data;
  if (!data) return null;
  if (!data.setUp) return <Empty picture="inspect">Costing isn&apos;t set up. An admin chooses the work in progress and cost of sales accounts in Workshop settings.</Empty>;
  const wip = data.workInProgress;
  const tiesUp = /^-?0+(\.0+)?$/.test(wip.difference);
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={styles.costSummary}>
        <div><span>On jobs</span><strong><Money value={wip.onJobs} /></strong></div>
        <div><span>Unallocated</span><strong><Money value={wip.notOnJobs} /></strong></div>
        <div><span>Ledger balance</span><strong><Money value={wip.ledgerBalance} /></strong></div>
      </div>
      <Card
        title={`Unallocated bill lines (${data.lines.length})`}
        description={`Approved bill lines coded to ${wip.account.code} ${wip.account.name} that aren't on a job yet. Metal goes by weight across the pieces of that metal in a batch; freight, set-up and other flat charges go evenly per piece.`}
      >
        <div className={ui.stack}>
          {data.lines.length === 0 ? <Empty picture="inspect">Nothing waiting.</Empty> : null}
          {data.lines.map((line) => (
            <SplitLine key={line.billLineId} line={line} batches={batches.data?.batches ?? []} jobs={jobs.data?.jobs ?? []} organisationId={organisationId} canEdit={canEdit} busy={busy} run={run} />
          ))}
        </div>
      </Card>
      <details className={styles.fold}>
        <summary>Work in progress · {wip.jobs.length} jobs {tiesUp ? "" : "· Check balance"}</summary>
      <Card title="Work in progress" description="Each unsent job with the cost on it, and how that ties to the account in the ledger.">
        <div className={ui.stack}>
          <Field label="As at" hint="For a past day, it's worked out from what's on jobs now.">
            <DateInput value={asAt} onChange={(event) => setAsAt(event.target.value)} />
          </Field>
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Waiting on</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {wip.jobs.map((job) => (
                  <tr key={job.jobId}>
                    <td data-label="Job">{`${jobTitle(job)}${job.contactName ? ` · ${job.contactName}` : ""}`}</td>
                    <td data-label="Waiting on">{job.waitingOn ? WAITING_WORDS[job.waitingOn as Stage] : "—"}</td>
                    <td data-label="Cost">
                      <Money value={job.amount} />
                    </td>
                  </tr>
                ))}
                {(
                  [
                    ["On jobs", wip.onJobs],
                    ["On bills, not on a job yet", wip.notOnJobs],
                    [`${wip.account.code} ${wip.account.name} in the ledger`, wip.ledgerBalance],
                  ] as const
                ).map(([label, amount]) => (
                  <tr key={label}>
                    <td data-label="Job">{label}</td>
                    <td data-label="Waiting on" />
                    <td data-label="Cost">
                      <Money value={amount} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {tiesUp ? null : (
            <Notice tone="info">{`The ledger has ${wip.difference} more in ${wip.account.code} ${wip.account.name} than is on jobs and bills here: something else has been posted to that account.`}</Notice>
          )}
        </div>
      </Card>
      </details>
      <details className={styles.fold}>
        <summary>Allocation history ({data.splits.length})</summary>
      <Card title="On jobs" description="Bill lines put on jobs, the latest first.">
        <div className={ui.stack}>
          {data.splits.length === 0 ? <Empty picture="inspect">Nothing yet.</Empty> : null}
          {data.splits.map((split) => (
            <div key={split.id} className={ui.stack}>
              <div className={ui.row}>
                <strong>{`${split.description} · ${split.contactName} ${split.supplierInvoiceNumber}, ${formatDate(split.billDate)}`}</strong>
                <Money value={split.amount} />
                <Badge tone="neutral">{`${SPLIT_WORDS[split.method]}${split.metal ? `: ${split.metal}` : ""}`}</Badge>
                {canEdit && removing?.id !== split.id ? (
                  <Button size="small" variant="secondary" onClick={() => setRemoving({ id: split.id, reason: "" })}>
                    Take it off
                  </Button>
                ) : null}
              </div>
              <p>{split.shares.map((share) => `${jobTitle(share)} ${share.amount}${share.movedOn ? " (in cost of sales)" : ""}`).join("; ")}</p>
              {removing?.id === split.id ? (
                <div className={ui.row}>
                  <input aria-label="Why it's being taken off" placeholder="why" maxLength={500} value={removing.reason} onChange={(event) => setRemoving({ id: split.id, reason: event.target.value })} />
                  <Button
                    size="small"
                    variant="danger"
                    disabled={busy || removing.reason.trim() === ""}
                    onClick={() => run(async () => { await api(`/api/workshop/costs/${split.id}/remove`, { method: "POST", body: { organisationId, reason: removing.reason.trim() } }); setRemoving(null); })}
                  >
                    Take it off
                  </Button>
                  <Button size="small" variant="secondary" onClick={() => setRemoving(null)}>
                    Leave it
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Card>
      </details>
    </div>
  );
}

function SplitLine({ line, batches, jobs, organisationId, canEdit, busy, run }: { line: CostLine; batches: Batch[]; jobs: Job[]; organisationId: string; canEdit: boolean; busy: boolean; run: (work: () => Promise<unknown>) => Promise<void> }) {
  const [method, setMethod] = useState<SplitMethod>("even");
  const [batchId, setBatchId] = useState("");
  const [jobId, setJobId] = useState("");
  const [metal, setMetal] = useState("");
  const [key] = useState(() => newIdempotencyKey("workshop-cost"));
  const ready = method === "job" ? jobId !== "" : batchId !== "" && (method === "even" || metal.trim() !== "");
  const metals = [...new Set(jobs.map((job) => job.metal).filter((name): name is string => name !== null))].sort();
  return (
    <div className={ui.stack}>
      <div className={ui.row}>
        <strong>{line.description}</strong>
        <span>{`${line.contactName} ${line.supplierInvoiceNumber}, ${formatDate(line.billDate)}`}</span>
        <Money value={line.amount} />
      </div>
      {canEdit ? (
        <div className={ui.row}>
          <Field label="Split">
            <select value={method} onChange={(event) => setMethod(event.target.value as SplitMethod)}>
              {SPLIT_METHODS.map((name) => (
                <option key={name} value={name}>
                  {SPLIT_WORDS[name]}
                </option>
              ))}
            </select>
          </Field>
          {method === "job" ? (
            <Field label="Job">
              <select value={jobId} onChange={(event) => setJobId(event.target.value)}>
                <option value="">Choose a job</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {jobTitle(job)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Batch">
              <select value={batchId} onChange={(event) => setBatchId(event.target.value)}>
                <option value="">Choose a batch</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {`${BATCH_WORDS[batch.kind]}, sent ${formatDate(batch.sentOn)} (${batch.pieces} piece${batch.pieces === 1 ? "" : "s"})`}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {method === "weight" ? (
            <Field label="Metal">
              <select value={metal} onChange={(event) => setMetal(event.target.value)}>
                <option value="">Choose a metal</option>
                {metals.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Button
            size="small"
            disabled={busy || !ready}
            onClick={() => run(() => api("/api/workshop/costs", { method: "POST", body: { organisationId, billLineId: line.billLineId, method, batchId: method === "job" ? undefined : batchId, jobId: method === "job" ? jobId : undefined, metal: method === "weight" ? metal : undefined, idempotencyKey: key } }))}
          >
            Put it on
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** What each of the shop's order tags means (WKS2): a shop that keeps its orders' status by tag keeps doing so there. */
function StatusTags({ organisationId, canEdit }: { organisationId: string; canEdit: boolean }) {
  const tags = useApiData<{ tags: StatusTag[] }>("/api/workshop/status-tags", { organisationId });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const set = async (tag: string, stage: string) => {
    setBusy(true);
    setError(null);
    setSaid(null);
    try {
      const result = await api<{ jobsMoved: number }>("/api/workshop/status-tags", { method: "POST", body: { organisationId, tag, stage } });
      setSaid(`Saved: ${result.jobsMoved} job${result.jobsMoved === 1 ? "" : "s"} moved on.`);
      tags.reload();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const list = tags.data?.tags ?? [];
  return (
    <Card
      title="The shop's status tags"
      description="If you keep each order's status as a tag in the shop, Workshop follows it: when an order gets a tag that means a stage, its jobs move on to that stage. Taken from the tag's words until you choose. A job only ever moves on, never back."
    >
      <div className={ui.stack}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {said ? <Notice tone="success">{said}</Notice> : null}
        {tags.error ? <Notice tone="error">{tags.error}</Notice> : null}
        {tags.data && list.length === 0 ? <Empty picture="inspect">No order with a job has a tag yet. Tags come in the next time the shop is read.</Empty> : null}
        {list.length > 0 ? (
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Tag</th>
                  <th>Orders</th>
                  <th>Means</th>
                </tr>
              </thead>
              <tbody>
                {list.map((tag) => (
                  <tr key={tag.key}>
                    <td data-label="Tag">{tag.tag}</td>
                    <td data-label="Orders">{tag.orders}</td>
                    <td data-label="Means">
                      {canEdit ? (
                        <select aria-label={`What ${tag.tag} means`} value={tag.stage} disabled={busy} onChange={(event) => set(tag.tag, event.target.value)}>
                          {STATUS_TAG_STAGES.map((stage) => (
                            <option key={stage} value={stage}>
                              {STATUS_TAG_WORDS[stage]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        STATUS_TAG_WORDS[tag.stage]
                      )}
                      {tag.chosen ? "" : " (from its words)"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
