"use client";

import Link from "next/link";
import { Fragment, type FormEvent, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Empty, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import type { EntryPage, EntryToCheck, EntryView } from "@/lib/ledger/books-check-entries";
import styles from "./books-check.module.css";

const VIEWS: Array<{ key: EntryView; label: string; none: string }> = [
  { key: "look", label: "Look closely", none: "Nothing unusual to look at." },
  { key: "routine", label: "Routine", none: "No routine entries left to check." },
  { key: "query", label: "Queries", none: "No queries." },
  { key: "checked", label: "Checked", none: "Nothing checked yet." },
];

/** What the AI posted, to mark checked or query (BC1-BC5). */
export function AiEntries({ organisationId, asAt, onChanged }: { organisationId: string; asAt: string; onChanged: () => void }) {
  const [view, setView] = useState<EntryView>("look");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [querying, setQuerying] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loaded = useApiData<EntryPage>("/api/ledger/books-check/entries", { organisationId, asAt, view, page });
  const data = loaded.data;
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

  const ids = data?.entries.map((entry) => entry.journalId) ?? [];
  const allChosen = ids.length > 0 && ids.every((id) => chosen.has(id));
  const toggle = (id: string) => setChosen((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  const columns = done ? 5 : 6;

  return (
    <div className={styles.stack}>
      <div className={styles.bar}>
        <div className={styles.views} role="group" aria-label="Which entries">
          {VIEWS.map((entry) => (
            <button key={entry.key} type="button" className={styles.view} aria-pressed={view === entry.key} onClick={() => show(entry.key)}>
              {entry.label}{data ? ` (${data.counts[entry.key]})` : ""}
            </button>
          ))}
        </div>
        {!done && ids.length > 0 ? (
          <Button disabled={busy || chosen.size === 0} onClick={() => void send({ action: "check_entries", journalIds: [...chosen], status: "checked" })}>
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
                {done ? null : <th><input type="checkbox" aria-label="Choose every entry on this page" checked={allChosen} onChange={() => setChosen(allChosen ? new Set() : new Set(ids))} /></th>}
                <th>Date</th>
                <th>Entry</th>
                <th>Coded to</th>
                <th className={ui.num}>Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.entries.map((entry) => (
                <Fragment key={entry.journalId}>
                  <tr>
                    {done ? null : <td><input type="checkbox" aria-label={`Choose ${nameOf(entry)}`} checked={chosen.has(entry.journalId)} onChange={() => toggle(entry.journalId)} /></td>}
                    <td data-label="Date">{formatDate(entry.postingDate)}</td>
                    <td data-label="Entry">
                      <Link href={entry.source.href}>{nameOf(entry)}</Link>
                      {entry.source.contactName ? <span className={styles.sub}>{entry.source.contactName}</span> : null}
                      {entry.reasons.map((reason) => <span key={reason} className={styles.reason}>{reason}</span>)}
                      {entry.check ? <span className={styles.sub}>{entry.check.note ? `“${entry.check.note}” ` : ""}{entry.check.byEmail}, {formatDateTime(entry.check.at)}</span> : null}
                    </td>
                    <td data-label="Coded to">{entry.codedTo.join(", ")}</td>
                    <td data-label="Amount" className={ui.num}>{formatMoney(entry.total)}</td>
                    <td>
                      <div className={styles.rowActions}>
                        <Button size="small" variant="secondary" aria-expanded={open === entry.journalId} onClick={() => setOpen(open === entry.journalId ? null : entry.journalId)}>Lines</Button>
                        {view === "look" || view === "routine" ? <Button size="small" variant="secondary" disabled={busy} onClick={() => setQuerying(entry.journalId)}>Query</Button> : null}
                        {entry.check ? <Button size="small" variant="secondary" disabled={busy} onClick={() => void send({ action: "uncheck_entries", journalIds: [entry.journalId] })}>Undo</Button> : null}
                      </div>
                    </td>
                  </tr>
                  {querying === entry.journalId ? (
                    <tr className={styles.detail}><td colSpan={columns}><QueryForm busy={busy} onCancel={() => setQuerying(null)} onSend={(text) => void send({ action: "check_entries", journalIds: [entry.journalId], status: "query", note: text })} /></td></tr>
                  ) : null}
                  {open === entry.journalId ? <tr className={styles.detail}><td colSpan={columns}><Lines entry={entry} /></td></tr> : null}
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

function nameOf(entry: EntryToCheck): string {
  return `${entry.source.kindLabel} ${entry.source.number}`.trim();
}

function Lines({ entry }: { entry: EntryToCheck }) {
  return (
    <div className={styles.stack}>
      <div className={styles.lines}>
        <span className={styles.lineHead}>Account</span><span className={styles.lineHead}>Debit</span><span className={styles.lineHead}>Credit</span>
        {entry.lines.map((line, index) => (
          <Fragment key={index}>
            <span>{line.accountCode} {line.accountName}{line.description ? <span className={styles.sub}>{line.description}</span> : null}</span>
            <span>{line.debit === "0.00" ? "" : formatMoney(line.debit)}</span>
            <span>{line.credit === "0.00" ? "" : formatMoney(line.credit)}</span>
          </Fragment>
        ))}
      </div>
      <span className={styles.sub}>Posted through {entry.via}</span>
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
