"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { frequencies, reviews, type Frequency, type ReviewKind } from "@/lib/ai/review-schedule";
import type { ReviewQueue } from "@/lib/ai/reviews";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatDateTime } from "@/lib/format";

const labels = { off: "Off", daily: "Every day", weekly: "Mondays", monthly: "First of each month" };

export function ReviewPanel({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const path = "/api/ai/reviews";
  const { data, error, reload } = useApiData<ReviewQueue>(can("viewer") ? path : null, { organisationId });
  const [busy, setBusy] = useState<ReviewKind | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const pending = data?.items.some(item => item.requestedAt && !item.retryAt);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(reload, 15000);
    return () => clearInterval(timer);
  }, [pending, reload]);

  async function change(kind: ReviewKind, cadence?: Frequency) {
    setBusy(kind);
    setProblem(null);
    try {
      await api(path, { method: "POST", body: { organisationId, kind, action: cadence ? "schedule" : "run", cadence } });
    } catch (caught) {
      setProblem(errorMessage(caught));
    } finally {
      reload();
      setBusy(null);
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data?.enabled) return null;
  return (
    <Card title="My accounting checks"
      description={`Tohyee checks these books at 7 am (${data.zone}) on the days you choose. Your connected AI can read the results. Checks never post transactions or close a period.`}
      actions={<Button size="small" variant="secondary" onClick={reload}>Refresh</Button>}>
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead><tr><th>Check</th><th>Latest result</th><th>Schedule</th><th>Action</th></tr></thead>
          <tbody>{data.items.map(item => {
            const latest = item.history[0];
            return <tr key={item.kind}>
              <td><Link href={reviews[item.kind].href}>{item.title}</Link>
                {item.kind === "drafts" ? <div><Link href="/operations/bills?show=drafts">Open draft bills</Link></div> : null}</td>
              <td>
                {item.retryAt ? <div><Badge tone="red">Check failed</Badge> Retrying after {formatDateTime(item.retryAt)}</div>
                  : item.requestedAt ? <Badge tone="blue">Queued</Badge> : null}
                {latest ? <>
                  <div><Badge tone={latest.count ? "amber" : "green"}>{latest.count ? "Review" : "Clear"}</Badge> {latest.summary}</div>
                  <small className={ui.muted}>{formatDateTime(latest.at)} · {latest.scheduled ? "Scheduled" : "Manual"}</small>
                  {item.history.length > 1 ? <details><summary>Earlier checks</summary>
                    <ul>{item.history.slice(1).map(entry => <li key={entry.at}>{formatDateTime(entry.at)} · {entry.summary}</li>)}</ul>
                  </details> : null}
                </> : <div>No result yet</div>}
              </td>
              <td>
                <select aria-label={`Schedule for ${item.title}`} value={item.cadence} disabled={!!busy}
                  onChange={event => void change(item.kind, event.target.value as Frequency)}>
                  {frequencies.map(freq => <option key={freq} value={freq}>{labels[freq]}</option>)}
                </select>
                {item.nextDate ? <div className={ui.muted}>Next {formatDate(item.nextDate)}</div> : null}
              </td>
              <td><Button size="small" variant="secondary" disabled={!!busy} onClick={() => void change(item.kind)}>
                {busy === item.kind ? "Working…" : item.retryAt ? "Retry now" : "Run now"}
              </Button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </Card>
  );
}
