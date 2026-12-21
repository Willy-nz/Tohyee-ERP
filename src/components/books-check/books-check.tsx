"use client";

import { useState } from "react";
import { BalancesToCheck } from "@/components/books-check/balances";
import { EntriesToCheck, MatchesToCheck } from "@/components/books-check/entries";
import { MonthEndChecks, UnusualMonth } from "@/components/books-check/month";
import { useApiData } from "@/components/hooks";
import { Notice, PageHeader, RefreshProblem, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { addDays, monthEndOf, monthLabel, monthStartOf } from "@/lib/financial-year";
import { todayInBrowser } from "@/lib/format";
import type { BooksCheck } from "@/lib/ledger/books-check";
import type { EntryCounts } from "@/lib/ledger/books-check-entries";
import type { PeriodList } from "@/lib/ledger/period-close";
import styles from "./books-check.module.css";

type Tab = "transactions" | "journals" | "matches" | "balances" | "unusual" | "month";

/** Accounting > Books check (BC1-BC13): a person goes over a month, starting with what the AI did. */
export function BooksCheckScreen({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const allowed = can("bookkeeper");
  const lastMonth = addDays(monthStartOf(todayInBrowser()), -1);
  const [periodEnd, setPeriodEnd] = useState(lastMonth);
  const [tab, setTab] = useState<Tab>("transactions");
  const periods = useApiData<{ periods: PeriodList }>(allowed ? "/api/ledger/period-close" : null, { organisationId });
  const loaded = useApiData<{ check: BooksCheck }>(allowed ? "/api/ledger/books-check" : null, { organisationId, periodEnd });
  if (!allowed) return (<><PageHeader title="Books check" /><Notice tone="info">Books check is for bookkeepers, admins and owners.</Notice></>);

  const known = periods.data?.periods.years.flatMap((year) => year.months.map((month) => month.end)) ?? [];
  const months = [...new Set([...known, periodEnd, lastMonth, monthEndOf(todayInBrowser())])].sort().reverse();
  const check = loaded.data?.check;
  const toDo = check ? check.balances.filter((balance) => balance.state !== "agrees" && balance.state !== "checked") : [];
  const warnings = check ? check.checks.filter((entry) => entry.status === "warning").length : 0;

  const tiles: Array<{ key: Tab; label: string; figure: number | null; note: string }> = check
    ? [
        { key: "transactions", label: "AI transactions", ...counted(check.transactions) },
        { key: "journals", label: "Journals", ...counted(check.journals) },
        { key: "matches", label: "AI bank matches", ...counted(check.matches) },
        { key: "balances", label: "Balances", figure: toDo.length, note: `${check.balances.length - toDo.length} of ${check.balances.length} agreed` },
        { key: "unusual", label: "Unusual amounts", figure: check.unusual?.length ?? null, note: check.unusual ? "Unlike other months" : "Not enough history yet" },
        { key: "month", label: "Month-end checks", figure: warnings, note: warnings ? "Need attention" : "Nothing needs attention" },
      ]
    : [];

  return (
    <>
      <PageHeader
        title="Books check"
        actions={
          <select className={styles.month} aria-label="Month" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)}>
            {months.map((end) => <option key={end} value={end}>{monthLabel(end)}</option>)}
          </select>
        }
      />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : null}
      <RefreshProblem problem={loaded.refreshError} loadedAt={loaded.loadedAt} onRetry={loaded.reload} />
      {!check ? (loaded.error ? null : <p className={ui.muted} role="status">Checking {monthLabel(periodEnd)}…</p>) : (
        <div className={styles.stack}>
          <div className={styles.tiles} role="tablist" aria-label="Books check">
            {tiles.map((tile) => (
              <button key={tile.key} type="button" role="tab" aria-selected={tab === tile.key} className={styles.tile} onClick={() => setTab(tile.key)}>
                <span className={styles.tileLabel}>{tile.label}</span>
                <span className={`${styles.tileFigure} ${tile.figure === 0 ? styles.tileDone : ""}`}>{tile.figure ?? "—"}</span>
                <span className={styles.tileNote}>{tile.note}</span>
              </button>
            ))}
          </div>
          {tab === "transactions" || tab === "journals" ? <EntriesToCheck key={`${tab}-${periodEnd}`} set={tab} organisationId={organisationId} asAt={periodEnd} onChanged={loaded.reload} /> : null}
          {tab === "matches" ? <MatchesToCheck key={periodEnd} organisationId={organisationId} asAt={periodEnd} onChanged={loaded.reload} /> : null}
          {tab === "balances" ? <BalancesToCheck organisationId={organisationId} check={check} onChanged={loaded.reload} /> : null}
          {tab === "unusual" ? <UnusualMonth check={check} /> : null}
          {tab === "month" ? <MonthEndChecks check={check} /> : null}
        </div>
      )}
    </>
  );
}

function counted(counts: EntryCounts): { figure: number; note: string } {
  const parts = [counts.look > 0 ? `${counts.look} to look at closely` : "", counts.query > 0 ? `${counts.query} ${counts.query === 1 ? "query" : "queries"}` : ""].filter(Boolean);
  return { figure: counts.look + counts.routine, note: parts.join(", ") || (counts.routine > 0 ? "Nothing unusual" : "All checked") };
}
