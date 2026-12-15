"use client";

import { AiFiles } from "@/components/ai-files";
import { useEffect, useState } from "react";
import { Chart } from "@/components/analytics/chart";
import { useApiData } from "@/components/hooks";
import { Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import type { AiDashboard, DashboardWithData } from "@/lib/ai-workspace/dashboards";
import type { Dataset, QueryResult } from "@/lib/ai-workspace/datasets";
import type { ChartKind } from "@/lib/analytics/chart-spec";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime } from "@/lib/format";

const TABS = [
  { key: "dashboards", label: "Dashboards" },
  { key: "tables", label: "Tables" },
  { key: "files", label: "Files for the AI" },
] as const;
type Tab = (typeof TABS)[number]["key"];

function ResultTable({ result }: { result: QueryResult }) {
  if (result.rows.length === 0) return <Empty>No rows.</Empty>;
  return (
    <div className={ui.tableWrap}>
      <table className={ui.table}>
        <thead>
          <tr>
            {result.columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row, index) => (
            <tr key={index}>
              {result.columns.map((column) => (
                <td key={column}>{row[column] === null || row[column] === undefined ? "" : String(row[column])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {result.truncated ? <p className={ui.muted}>Only the first rows are shown.</p> : null}
    </div>
  );
}

function Tables({ organisationId }: { organisationId: string }) {
  const datasets = useApiData<{ datasets: Dataset[] }>("/api/ai-workspace/datasets", { organisationId });
  const [open, setOpen] = useState<string | null>(null);
  const rows = useApiData<{ dataset: Dataset; rows: QueryResult }>(open ? `/api/ai-workspace/datasets/${encodeURIComponent(open)}` : null, { organisationId });
  return (
    <Card title="The AI's tables">
      {datasets.error ? <Notice tone="error">{datasets.error}</Notice> : null}
      {datasets.data && datasets.data.datasets.length === 0 ? <Empty>No tables yet. Ask your AI to organise a file you&apos;ve added.</Empty> : null}
      {(datasets.data?.datasets ?? []).map((dataset) => (
        <div key={dataset.id} style={{ borderTop: "1px solid var(--border)", padding: "10px 0" }}>
          <div className={ui.rowButtons} style={{ justifyContent: "space-between" }}>
            <div>
              <strong>{dataset.name}</strong> <span className={ui.muted}>· {dataset.rowCount.toLocaleString("en-NZ")} rows · updated {formatDateTime(dataset.updatedAt)}</span>
              <div className={ui.muted}>{dataset.description}</div>
              <div className={ui.muted}>Columns: {dataset.columns.map((column) => `${column.name} (${column.type})`).join(", ")}</div>
            </div>
            <Button variant="secondary" size="small" onClick={() => setOpen(open === dataset.name ? null : dataset.name)}>
              {open === dataset.name ? "Hide rows" : "Show rows"}
            </Button>
          </div>
          {open === dataset.name && rows.data ? <ResultTable result={rows.data.rows} /> : null}
        </div>
      ))}
    </Card>
  );
}

function Tile({ tile, result }: { tile: DashboardWithData["tiles"][number]; result: DashboardWithData["results"][number] }) {
  if ("error" in result) return <Notice tone="error">{result.error}</Notice>;
  if (tile.kind === "table") return <ResultTable result={result} />;
  const measureLabels = result.columns.slice(result.columns.length - tile.measures.length);
  const category = result.columns[0] ?? "";
  return (
    <Chart
      spec={{ kind: tile.kind as ChartKind, category, series: measureLabels.map((label) => ({ field: label, label })), valueFormat: "number", title: tile.title }}
      rows={result.rows as Record<string, string | number | null>[]}
    />
  );
}

function Dashboard({ organisationId, id }: { organisationId: string; id: string }) {
  const dashboard = useApiData<{ dashboard: DashboardWithData }>(`/api/ai-workspace/dashboards/${id}`, { organisationId });
  if (dashboard.error) return <Notice tone="error">{dashboard.error}</Notice>;
  if (!dashboard.data) return <p className={ui.muted}>Loading…</p>;
  const data = dashboard.data.dashboard;
  const placed = data.tiles.map((tile, index) => ({ tile, index }));
  const kpis = placed.filter(({ tile }) => tile.kind === "kpi");
  const others = placed.filter(({ tile }) => tile.kind !== "kpi");
  return (
    <>
      {data.description ? <p className={ui.muted}>{data.description}</p> : null}
      {/* Single numbers sit together in a compact row; charts and tables get the wider grid. */}
      {kpis.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 200px), 1fr))", gap: 16, marginBottom: 16 }}>
          {kpis.map(({ tile, index }) => (
            <Card key={index} description={tile.note}>
              <Tile tile={tile} result={data.results[index]} />
            </Card>
          ))}
        </div>
      ) : null}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 16 }}>
        {others.map(({ tile, index }) => (
          <div key={index} style={tile.width === 2 ? { gridColumn: "1 / -1" } : undefined}>
            <Card title={tile.kind === "table" ? tile.title : undefined} description={tile.note}>
              <Tile tile={tile} result={data.results[index]} />
            </Card>
          </div>
        ))}
      </div>
    </>
  );
}

type Moved = { dashboard: { id: string; name: string }; left: Array<{ title: string; why: string }>; archived: boolean };

function Dashboards({ organisationId }: { organisationId: string }) {
  const list = useApiData<{ dashboards: AiDashboard[] }>("/api/ai-workspace/dashboards", { organisationId });
  const { can } = useWorkspace();
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moved, setMoved] = useState<Moved | null>(null);
  const dashboards = list.data?.dashboards ?? [];
  const current = chosen ?? dashboards[0]?.id ?? null;
  // Reports live in Analytics now: this makes the same tiles there, over the same tables.
  async function move(id: string) {
    setBusy(true);
    setError(null);
    setMoved(null);
    try {
      setMoved(await api<Moved>(`/api/ai-workspace/dashboards/${id}/move`, { method: "POST", body: { organisationId } }));
      setChosen(null);
      list.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Card
        title="Dashboards"
        actions={
          dashboards.length > 1 ? (
            <Field label="Dashboard">
              <select value={current ?? ""} onChange={(event) => setChosen(event.target.value)}>
                {dashboards.map((dashboard) => (
                  <option key={dashboard.id} value={dashboard.id}>
                    {dashboard.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : null
        }
      >
        {list.error ? <Notice tone="error">{list.error}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {moved ? (
          <Notice tone={moved.left.length ? "warning" : "success"}>
            <a href={`/analytics/dashboards/${moved.dashboard.id}`}>{moved.dashboard.name}</a> is now an Analytics report.{" "}
            {moved.archived
              ? "The old dashboard has been archived."
              : `The old dashboard is still here, because ${moved.left.length === 1 ? "one tile" : `${moved.left.length} tiles`} couldn't move:`}
            {moved.left.length ? (
              <ul>
                {moved.left.map((entry, index) => (
                  <li key={index}>
                    {entry.title}: {entry.why}
                  </li>
                ))}
              </ul>
            ) : null}
          </Notice>
        ) : null}
        {list.data && dashboards.length === 0 ? <Empty>{moved ? "No dashboards left here." : "No dashboards yet. New reports are made in Analytics."}</Empty> : null}
        {dashboards.length === 1 ? <h3 className={ui.cardTitle}>{dashboards[0].name}</h3> : null}
        {current && can("bookkeeper") ? (
          <p>
            <Button variant="secondary" size="small" onClick={() => void move(current)} disabled={busy}>
              {busy ? "Moving…" : "Move to Analytics"}
            </Button>{" "}
            <span className={ui.muted}>Makes an Analytics report with the same tiles, where it can have a theme, dates and a history.</span>
          </p>
        ) : null}
      </Card>
      {current ? <Dashboard key={current} organisationId={organisationId} id={current} /> : null}
    </>
  );
}

/** What your AI keeps and makes (AIW3-AIW7): its dashboards and tables, and the files left for it. */
export function AiWorkspace({ organisationId }: { organisationId: string }) {
  const [tab, setTab] = useState<Tab>("dashboards");
  // A link ending #files opens on Files for the AI (the Android app's "Open Files for the AI", AIW22).
  useEffect(() => {
    const fromLink = () => {
      if (window.location.hash === "#files") setTab("files");
    };
    fromLink();
    window.addEventListener("hashchange", fromLink);
    return () => window.removeEventListener("hashchange", fromLink);
  }, []);
  return (
    <>
      <div className={ui.tabs} role="tablist" aria-label="AI workspace">
        {TABS.map((entry) => (
          <button key={entry.key} type="button" role="tab" aria-selected={tab === entry.key} className={`${ui.tab} ${tab === entry.key ? ui.tabActive : ""}`} onClick={() => setTab(entry.key)}>
            {entry.label}
          </button>
        ))}
      </div>
      {tab === "dashboards" ? <Dashboards organisationId={organisationId} /> : null}
      {tab === "tables" ? <Tables organisationId={organisationId} /> : null}
      {tab === "files" ? <AiFiles organisationId={organisationId} /> : null}
    </>
  );
}
