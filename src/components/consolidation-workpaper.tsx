"use client";

import { useState } from "react";
import { Money } from "@/components/books";
import { Button, Field, Notice, ui } from "@/components/ui";
import type { ReportSnapshot } from "@/lib/consolidation/snapshots";
import type { ConsolidatedReport } from "@/lib/consolidation/types";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatDateTime } from "@/lib/format";

export function ConsolidationWorkpaper({ report }: { report: ConsolidatedReport }) {
  const [exceptions, setExceptions] = useState(false);
  const [search, setSearch] = useState("");
  if (!report.workpaper) return <p className={ui.muted}>This copy predates the source workpaper.</p>;
  const { pairs, profit } = report.workpaper;
  const members = new Map(report.group.members.map((member) => [member.organisationId, member]));
  const name = (id: string) => members.get(id)?.name ?? id;
  const count = pairs.filter((pair) => pair.status !== "agrees").length;
  const shown = pairs.filter((pair) => (!exceptions || pair.status !== "agrees") &&
    [name(pair.left), name(pair.right), ...pair.sources.flatMap((s) => [s.label, s.groupKey])]
      .some((value) => value.toLowerCase().includes(search.trim().toLowerCase())));
  return (
    <>
      {profit ? (
        <details>
          <summary>Profit reconciliation · {report.currencyCode}</summary>
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <tbody>
                {Object.entries(profit.amounts).map(([id, value]) => (
                  <tr key={id}><th scope="row">{name(id)}</th><td className={ui.num}><Money value={value} /></td></tr>
                ))}
                {[
                  ["Combined profit", profit.combined], ["Automatic eliminations", profit.automatic],
                  ["Unresolved differences put back", profit.restored], ["Group adjustments", profit.adjustments],
                  ["Consolidated profit", profit.consolidated],
                ].map(([label, value]) => (
                  <tr key={label}><th scope="row">{label}</th><td className={ui.num}><Money value={value} /></td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {profit.unexplained !== "0.00" ? <Notice tone="error">Unexplained difference {profit.unexplained}</Notice> : null}
          {profit.entries.map((entry, i) => (
            <p key={i}>Adjustment #{entry.id} · {formatDate(entry.date)} · {name(entry.organisationId)} · {entry.accountCode} · <Money value={entry.effect} /></p>
          ))}
        </details>
      ) : null}
      <details open={count > 0}>
        <summary>Intercompany reconciliation · {count} of {pairs.length} comparisons need checking</summary>
        <p className={ui.muted}>Debits are positive and credits negative. Net agreement does not confirm individual transactions. Rates show {report.currencyCode} per local unit.</p>
        {pairs.length ? (
          <div className={ui.inlineForm}>
            <Field label="Entity or account"><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></Field>
            <label><input type="checkbox" checked={exceptions} onChange={(event) => setExceptions(event.target.checked)} /> Differences only</label>
          </div>
        ) : null}
        {shown.length === 0 ? <p className={ui.muted}>{pairs.length ? "No comparisons match the filters." : "No marked balances or linked amounts in this report."}</p> : (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>Entities and sources</th><th>First</th><th>Second</th><th>Difference ({report.currencyCode})</th></tr></thead>
              <tbody>
                {shown.map((pair) => (
                  <tr key={JSON.stringify([pair.left, pair.right, pair.basis])}>
                    <td>
                      <details>
                        <summary>{name(pair.left)} ↔ {name(pair.right)} · {pair.basis === "contacts" ? "Receivables and payables" : "Marked accounts"}</summary>
                        {pair.sources.map((s, i) => (
                          <p key={i}>{name(s.from)} · {s.label} → {s.groupKey}<br />
                            {s.kind === "current" ? formatDate(s.period) : s.period.slice(0, 7)} · {s.kind} · {members.get(s.from)?.currencyCode} {s.local} × {s.rate} → {s.group} {report.currencyCode}
                          </p>
                        ))}
                      </details>
                    </td>
                    <td className={ui.num}><Money value={pair.leftAmount} /></td>
                    <td className={ui.num}><Money value={pair.rightAmount} /></td>
                    <td className={ui.num}><Money value={pair.difference} /><br />
                      {pair.status === "agrees" ? "Agrees in total" : pair.status === "one_sided" ? "One side nets to zero" : "Check difference"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </>
  );
}

export function SnapshotDecision({ snapshot, groupId, reload }: { snapshot: ReportSnapshot; groupId: string; reload: () => void }) {
  const [note, setNote] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const review = snapshot.review;
  if (review) return <p><strong>{review.decision === "returned" ? "Returned" : snapshot.approvalWarning ? "Approved with warnings accepted" : "Approved"}</strong> by {review.reviewer} · {formatDateTime(review.reviewedAt)} · {review.note}</p>;
  const save = async (decision: "approved" | "returned") => {
    setPending(true);
    setError("");
    try {
      await api(`/api/consolidation/groups/${groupId}/snapshots/${snapshot.id}`, { method: "POST", body: { decision, note, ...(decision === "approved" && snapshot.approvalWarning ? { acceptWarnings: accepted } : {}) } });
      reload();
    } catch (caught) {
      setError(errorMessage(caught));
      setPending(false);
    }
  };
  return (
    <>
      {snapshot.body.notices.map((message, i) => <Notice key={i} tone="warning">{message}</Notice>)}
      {snapshot.approvalBlock || snapshot.approvalWarning ? <Notice tone="warning">{snapshot.approvalBlock ?? snapshot.approvalWarning}</Notice> : null}
      {snapshot.canReview ? (
        <>
          <p>One final decision for this copy only. A returned report needs a new copy. This does not lock the period or post entries.</p>
          <Field label="Review note"><textarea maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
          {snapshot.approvalWarning && !snapshot.approvalBlock ? (
            <label>
              <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /> I accept these warnings and differences, and my note says why
            </label>
          ) : null}
          <div className={ui.inlineForm}>
            <Button disabled={pending || !note.trim() || !!snapshot.approvalBlock || (!!snapshot.approvalWarning && !accepted)} onClick={() => save("approved")}>Approve copy</Button>
            <Button variant="secondary" disabled={pending || !note.trim()} onClick={() => save("returned")}>Return for correction</Button>
          </div>
          {error ? <Notice tone="error">{error}</Notice> : null}
        </>
      ) : <p className={ui.muted}>Awaiting a different admin or owner with access to every current and saved member.</p>}
    </>
  );
}
