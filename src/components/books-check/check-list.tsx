"use client";

import { Fragment, type FormEvent, type ReactNode, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Empty, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime } from "@/lib/format";
import type { EntryCounts, EntryView } from "@/lib/books-check/books-check-entries";
import styles from "./books-check.module.css";

export type CheckRow = {
  id: string;
  /** What it's called, for screen readers. */
  name: string;
  /** One cell for each heading. */
  cells: Array<{ content: ReactNode; numeric?: boolean }>;
  reasons: string[];
  /** Shown under the row on "Lines". */
  detail?: ReactNode;
  check: { status: "checked" | "query"; note: string | null; byEmail: string; at: string } | null;
};

export type CheckPage = { counts: EntryCounts; page: number; pages: number; rows: CheckRow[] };

const VIEWS: Array<{ key: EntryView; label: string; none: string }> = [
  { key: "look", label: "Look closely", none: "Nothing unusual to look at." },
  { key: "routine", label: "Routine", none: "Nothing routine left to check." },
  { key: "query", label: "Queries", none: "No queries." },
  { key: "checked", label: "Checked", none: "Nothing checked yet." },
];

/**
 * A list a person works through: tick what's right, query what isn't. Used
 * for transactions, journals and bank matches, so they work the same way.
 * `headings[1]` is the main column: the reasons and the check go under it.
 */
export function CheckList<T>({ organisationId, asAt, path, query, headings, toPage, actions, onChanged }: {
  organisationId: string;
  asAt: string;
  path: string;
  query?: Record<string, string>;
  headings: Array<{ label: string; numeric?: boolean }>;
  toPage: (data: T) => CheckPage;
  actions: { check: string; uncheck: string };
  onChanged: () => void;
}) {
  const [view, setView] = useState<EntryView>("look");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [querying, setQuerying] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loaded = useApiData<T>(path, { organisationId, asAt, view, page, ...query });
  const data = loaded.data ? toPage(loaded.data) : null;
  const done = view === "checked";

  function show(next: EntryView, nextPage = 1) {
    setView(next);
    setPage(nextPage);
    setChosen(new Set());
    setOpen(null);
    setQuerying(null);
    setError(null);
  }

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await api("/api/ledger/books-check", { method: "POST", body: { organisationId, ...body } });
      setChosen(new Set());
      setQuerying(null);
      loaded.reload();
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const ids = data?.rows.map((row) => row.id) ?? [];
  const allChosen = ids.length > 0 && ids.every((id) => chosen.has(id));
  const toggle = (id: string) => setChosen((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  const columns = headings.length + (done ? 1 : 2);

  return (
    <div className={styles.stack}>
      <div className={styles.bar}>
        <div className={styles.views} role="group" aria-label="Show">
          {VIEWS.map((entry) => (
            <button key={entry.key} type="button" className={styles.view} aria-pressed={view === entry.key} onClick={() => show(entry.key)}>
              {entry.label}{data ? ` (${data.counts[entry.key]})` : ""}
            </button>
          ))}
        </div>
        {!done && ids.length > 0 ? (
          <Button disabled={busy || chosen.size === 0} onClick={() => void send({ action: actions.check, ids: [...chosen], status: "checked" })}>
            {chosen.size === 0 ? "Mark checked" : `Mark ${chosen.size} checked`}
          </Button>
        ) : null}
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : null}
      {loaded.loading ? <p className={ui.muted} role="status">Loading…</p> : null}
      {data && ids.length === 0 ? <Empty>{VIEWS.find((entry) => entry.key === view)!.none}</Empty> : null}
      {data && ids.length > 0 ? (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackOnPhone}`}>
            <thead>
              <tr>
                {done ? null : <th><input type="checkbox" aria-label="Choose everything on this page" checked={allChosen} onChange={() => setChosen(allChosen ? new Set() : new Set(ids))} /></th>}
                {headings.map((heading) => <th key={heading.label} className={heading.numeric ? ui.num : undefined}>{heading.label}</th>)}
                <th />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <Fragment key={row.id}>
                  <tr>
                    {done ? null : <td><input type="checkbox" aria-label={`Choose ${row.name}`} checked={chosen.has(row.id)} onChange={() => toggle(row.id)} /></td>}
                    {row.cells.map((cell, index) => (
                      <td key={headings[index].label} data-label={headings[index].label} className={cell.numeric ? ui.num : undefined}>
                        {cell.content}
                        {index === 1 ? row.reasons.map((reason) => <span key={reason} className={styles.reason}>{reason}</span>) : null}
                        {index === 1 && row.check ? <span className={styles.sub}>{row.check.note ? `“${row.check.note}” ` : ""}{row.check.byEmail}, {formatDateTime(row.check.at)}</span> : null}
                      </td>
                    ))}
                    <td>
                      <div className={styles.rowActions}>
                        {row.detail ? <Button size="small" variant="secondary" aria-expanded={open === row.id} onClick={() => setOpen(open === row.id ? null : row.id)}>Lines</Button> : null}
                        {view === "look" || view === "routine" ? <Button size="small" variant="secondary" disabled={busy} onClick={() => setQuerying(row.id)}>Query</Button> : null}
                        {row.check ? <Button size="small" variant="secondary" disabled={busy} onClick={() => void send({ action: actions.uncheck, ids: [row.id] })}>Undo</Button> : null}
                      </div>
                    </td>
                  </tr>
                  {querying === row.id ? (
                    <tr className={styles.detail}><td colSpan={columns}><QueryForm busy={busy} onCancel={() => setQuerying(null)} onSend={(note) => void send({ action: actions.check, ids: [row.id], status: "query", note })} /></td></tr>
                  ) : null}
                  {open === row.id ? <tr className={styles.detail}><td colSpan={columns}>{row.detail}</td></tr> : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {data && data.pages > 1 ? (
        <div className={ui.actions}>
          <Button variant="secondary" disabled={data.page <= 1} onClick={() => show(view, data.page - 1)}>Newer</Button>
          <span className={ui.muted}>Page {data.page} of {data.pages}</span>
          <Button variant="secondary" disabled={data.page >= data.pages} onClick={() => show(view, data.page + 1)}>Older</Button>
        </div>
      ) : null}
    </div>
  );
}

function QueryForm({ busy, onSend, onCancel }: { busy: boolean; onSend: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSend(text);
  }
  return (
    <form className={styles.noteForm} onSubmit={submit}>
      <input autoFocus required maxLength={500} aria-label="What needs looking into?" placeholder="e.g. Is this personal?" value={text} onChange={(event) => setText(event.target.value)} />
      <Button type="submit" size="small" disabled={busy || !text.trim()}>Save query</Button>
      <Button type="button" size="small" variant="secondary" onClick={onCancel}>Cancel</Button>
    </form>
  );
}
