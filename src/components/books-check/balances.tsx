"use client";

import Link from "next/link";
import { Fragment, type FormEvent, useState } from "react";
import { Badge, Button, Empty, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { BalanceState, BalanceToCheck, BooksCheck } from "@/lib/books-check/books-check";
import styles from "./books-check.module.css";

const STATES: Record<BalanceState, { label: string; tone: "green" | "amber" | "neutral" }> = {
  agrees: { label: "Agrees", tone: "green" },
  checked: { label: "Checked", tone: "green" },
  differs: { label: "Doesn't agree", tone: "amber" },
  changed: { label: "Changed since checked", tone: "amber" },
  to_check: { label: "To check", tone: "neutral" },
};

/** Debits less credits, the way a trial balance writes it. */
function side(balance: string): string {
  return balance.startsWith("-") ? `${formatMoney(balance.slice(1))} Cr` : `${formatMoney(balance)} Dr`;
}

/** What backs up each balance sheet account (BC6, BC7). */
export function BalancesToCheck({ organisationId, check, onChanged }: { organisationId: string; check: BooksCheck; onChanged: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(account: BalanceToCheck, body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await api("/api/ledger/books-check", { method: "POST", body: { organisationId, accountId: account.accountId, periodEnd: check.periodEnd, ...body } });
      setOpen(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
      onChanged();
    }
  }

  if (check.balances.length === 0) return <Empty>No balances at the end of {check.label}.</Empty>;
  return (
    <div className={styles.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={ui.tableWrap}>
        <table className={`${ui.table} ${ui.stackOnPhone}`}>
          <thead><tr><th>Account</th><th className={ui.num}>Balance</th><th>Result</th><th>Backed up by</th><th /></tr></thead>
          <tbody>
            {check.balances.map((account) => (
              <Fragment key={account.accountId}>
                <tr>
                  <td data-label="Account"><Link href={account.href}>{account.code} {account.name}</Link></td>
                  <td data-label="Balance" className={ui.num}>{side(account.balance)}</td>
                  <td data-label="Result"><Badge tone={STATES[account.state].tone}>{STATES[account.state].label}</Badge></td>
                  <td data-label="Backed up by">
                    {account.detail}
                    {account.check ? <span className={styles.sub}>{account.state === "changed" ? `Was ${side(account.check.balance)}. ` : ""}{account.check.byEmail}, {formatDateTime(account.check.at)}</span> : null}
                  </td>
                  <td>
                    {account.automatic ? null : (
                      <div className={styles.rowActions}>
                        {account.state === "checked"
                          ? <Button size="small" variant="secondary" disabled={busy} onClick={() => void send(account, { action: "uncheck_balance" })}>Undo</Button>
                          : <Button size="small" variant="secondary" disabled={busy} onClick={() => setOpen(account.accountId)}>Check</Button>}
                      </div>
                    )}
                  </td>
                </tr>
                {open === account.accountId ? (
                  <tr className={styles.detail}>
                    <td colSpan={5}><AgreeForm busy={busy} differs={account.state === "differs"} onCancel={() => setOpen(null)} onSend={(note) => void send(account, { action: "check_balance", balance: account.balance, note })} /></td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AgreeForm({ busy, differs, onSend, onCancel }: { busy: boolean; differs: boolean; onSend: (note: string) => void; onCancel: () => void }) {
  const [note, setNote] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSend(note);
  }
  return (
    <form className={styles.noteForm} onSubmit={submit}>
      <input autoFocus required maxLength={500} aria-label={differs ? "Why is the difference all right?" : "What did you agree it to?"} placeholder={differs ? "Why it differs, e.g. opening balance" : "Agreed to, e.g. loan statement"} value={note} onChange={(event) => setNote(event.target.value)} />
      <Button type="submit" size="small" disabled={busy || !note.trim()}>Mark checked</Button>
      <Button type="button" size="small" variant="secondary" onClick={onCancel}>Cancel</Button>
    </form>
  );
}
