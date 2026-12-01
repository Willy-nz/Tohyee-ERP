"use client";

import { useState } from "react";
import type { FarmContext } from "@/components/farm-workspace";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatDateTime } from "@/lib/format";
import type { HerdTestResult, HerdTestSummary } from "@/lib/farming/herd-tests";

/*
 * Farm › Herd tests (HT3, HT6). The farm's herd tests as the testing
 * company reported them, with averages, each cow's figures, and Remove
 * for one saved wrongly. Tests usually come in through the AI, which
 * reads them from email; "Added by AI" says so.
 */

const show = (value: string | number | null) => (value === null ? "—" : String(value));

export function FarmHerdTests({ organisationId, farm }: FarmContext) {
  const { can } = useWorkspace();
  const [showRemoved, setShowRemoved] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const tests = useApiData<{ tests: HerdTestSummary[] }>(`/api/farming/farms/${farm.id}/herd-tests`, { organisationId, includeRemoved: showRemoved ? "true" : undefined });
  const list = tests.data?.tests ?? [];
  return (
    <div className={ui.stack}>
      {tests.error ? <Notice tone="error">{tests.error}</Notice> : null}
      <Card
        title="Herd tests"
        description="As the herd testing company reported them. Your AI can add them from the herd test emails in My mail."
        actions={
          <label className={ui.checkbox}>
            <input type="checkbox" checked={showRemoved} onChange={(event) => setShowRemoved(event.target.checked)} /> Show removed
          </label>
        }
      >
        {!tests.data && !tests.error ? <p className={ui.muted}>Loading…</p> : null}
        {tests.data && list.length === 0 ? <Empty picture="sensors">No herd tests yet.</Empty> : null}
        {list.length ? (
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Tester</th>
                  <th className={ui.num}>Cows</th>
                  <th className={ui.num}>Litres</th>
                  <th className={ui.num}>Fat %</th>
                  <th className={ui.num}>Protein %</th>
                  <th className={ui.num}>Milk solids kg</th>
                  <th className={ui.num}>SCC (000)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((test) => (
                  <tr key={test.id}>
                    <td data-label="Date">
                      <button type="button" className={ui.linkButton} onClick={() => setOpen(open === test.id ? null : test.id)}>
                        {formatDate(test.testedOn)}
                      </button>
                      {test.source === "ai" ? (
                        <>
                          {" "}
                          <Badge tone="neutral">Added by AI</Badge>
                        </>
                      ) : null}
                      {test.status === "removed" ? (
                        <>
                          {" "}
                          <Badge tone="amber">Removed</Badge>
                        </>
                      ) : null}
                    </td>
                    <td data-label="Tester">{test.tester ?? "—"}</td>
                    <td data-label="Cows" className={ui.num}>{test.cows}</td>
                    <td data-label="Litres" className={ui.num}>{show(test.average.litres)}</td>
                    <td data-label="Fat %" className={ui.num}>{show(test.average.fatPercent)}</td>
                    <td data-label="Protein %" className={ui.num}>{show(test.average.proteinPercent)}</td>
                    <td data-label="Milk solids kg" className={ui.num}>{show(test.average.milkSolidsKg)}</td>
                    <td data-label="SCC (000)" className={ui.num}>{show(test.average.sccThousands)}</td>
                    <td>
                      <Button size="small" variant="secondary" onClick={() => setOpen(open === test.id ? null : test.id)}>
                        {open === test.id ? "Hide" : "Cows"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
      {open ? <HerdTestDetail key={open} organisationId={organisationId} id={open} canRemove={can("bookkeeper")} onRemoved={() => (setOpen(null), tests.reload())} /> : null}
    </div>
  );
}

function HerdTestDetail({ organisationId, id, canRemove, onRemoved }: { organisationId: string; id: string; canRemove: boolean; onRemoved: () => void }) {
  const test = useApiData<HerdTestSummary & { results: HerdTestResult[] }>(`/api/farming/herd-tests/${id}`, { organisationId });
  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = test.data;
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/farming/herd-tests/${id}/remove`, { method: "POST", body: { organisationId, reason } });
      onRemoved();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  if (test.error) return <Notice tone="error">{test.error}</Notice>;
  if (!data) return <p className={ui.muted}>Loading…</p>;
  return (
    <Card
      title={`Herd test, ${formatDate(data.testedOn)}`}
      description={`${data.cows} cows${data.tester ? ` · ${data.tester}` : ""} · added by ${data.createdByEmail}${data.source === "ai" ? " through an AI connection" : ""} on ${formatDateTime(data.createdAt)}`}
      actions={
        canRemove && data.status === "active" && !removing ? (
          <Button size="small" variant="danger" onClick={() => setRemoving(true)}>
            Remove
          </Button>
        ) : null
      }
    >
      <div className={ui.stack}>
        {data.note ? <p>{data.note}</p> : null}
        {data.status === "removed" ? <Notice tone="warning">Removed: {data.removedReason}</Notice> : null}
        {removing ? (
          <div className={ui.stack}>
            <Field label="Why remove it?" hint="It's kept, marked removed with this reason, and no longer counted.">
              <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder="e.g. the wrong test day" />
            </Field>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <div className={ui.actions}>
              <Button variant="danger" disabled={busy || !reason.trim()} onClick={() => void remove()}>
                {busy ? "Removing…" : "Remove this herd test"}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setRemoving(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackOnPhone}`}>
            <thead>
              <tr>
                <th>Cow</th>
                <th className={ui.num}>Litres</th>
                <th className={ui.num}>Fat %</th>
                <th className={ui.num}>Protein %</th>
                <th className={ui.num}>Fat kg</th>
                <th className={ui.num}>Protein kg</th>
                <th className={ui.num}>Milk solids kg</th>
                <th className={ui.num}>SCC (000)</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((row) => (
                <tr key={row.animalId}>
                  <td data-label="Cow">{row.tag}</td>
                  <td data-label="Litres" className={ui.num}>{show(row.litres)}</td>
                  <td data-label="Fat %" className={ui.num}>{show(row.fatPercent)}</td>
                  <td data-label="Protein %" className={ui.num}>{show(row.proteinPercent)}</td>
                  <td data-label="Fat kg" className={ui.num}>{show(row.fatKg)}</td>
                  <td data-label="Protein kg" className={ui.num}>{show(row.proteinKg)}</td>
                  <td data-label="Milk solids kg" className={ui.num}>{show(row.milkSolidsKg)}</td>
                  <td data-label="SCC (000)" className={ui.num}>{show(row.sccThousands)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
