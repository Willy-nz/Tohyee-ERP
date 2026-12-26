"use client";

import { type FormEvent,useState } from "react";
import { DateInput } from "@/components/date-input";
import { Money } from "@/components/books";
import { useApiData } from "@/components/hooks";
import { Badge,Button,Card,Field,Notice,ui } from "@/components/ui";
import { api,errorMessage,newIdempotencyKey } from "@/lib/client/api";
import { formatDate,formatMoney } from "@/lib/format";
import { DIVIDEND_BOOKED,DIVIDEND_BOOKED_LABELS,type DividendBooked } from "@/lib/tax/income/dividend-list";
import type { FoundDividend } from "@/lib/tax/income/dividends";
import { Status,Supported } from "@/components/income-tax/shared";

const EMPTY = { paidOn: "", company: "", netReceived: "", imputationCredit: "", rwt: "", booked: "" as DividendBooked | "" };

/** What a dividend found in the books can fill in; the rest is for the person to type from its statement. */
function fromFound(found: FoundDividend): typeof EMPTY {
  const cash = found.booked !== "full";
  return { paidOn: found.paidOn, company: found.company, netReceived: cash ? (found.amount ?? "") : "", imputationCredit: found.imputationCredit ?? "", rwt: "", booked: found.booked ?? "" };
}

/** Dividends received in the year (ITX83, ITX84): found in the books to confirm, or typed from their statements. */
export function DividendsCard({ organisationId, report, onSaved, onClose }: { organisationId: string; report: Supported; onSaved: () => void; onClose: () => void }) {
  const loaded = useApiData<{ found: FoundDividend[] }>("/api/income-tax/dividends", { organisationId, incomeYear: report.incomeYear });
  const [form, setForm] = useState(EMPTY);
  const [key, setKey] = useState(() => newIdempotencyKey("dividend"));
  const [status, setStatus] = useState<Status>(null);
  const listed = report.dividends.length > 0;
  // Once there's a list, the form waits behind its button.
  const [open, setOpen] = useState(!listed);
  const set = (change: Partial<typeof EMPTY>) => setForm((current) => ({ ...current, ...change }));
  const found = loaded.data?.found ?? [];
  const typedTotal = report.typed.imputationCredits;
  async function add(event: FormEvent) {
    event.preventDefault();
    try {
      await api("/api/income-tax/dividends", { method: "POST", body: { organisationId, idempotencyKey: key, incomeYear: report.incomeYear, ...form } });
      setForm(EMPTY);
      setOpen(false);
      setKey(newIdempotencyKey("dividend"));
      setStatus(null);
      loaded.reload();
      onSaved();
    } catch (error) {
      setStatus({ tone: "error", text: errorMessage(error) });
    }
  }
  async function remove(id: string) {
    try {
      await api(`/api/income-tax/dividends/${id}`, { method: "DELETE", query: { organisationId } });
      loaded.reload();
      onSaved();
    } catch (error) {
      setStatus({ tone: "error", text: errorMessage(error) });
    }
  }
  return (
    <Card title="Dividends received" actions={!listed || !open ? <Button size="small" variant="secondary" onClick={listed ? () => setOpen(true) : onClose}>{listed ? "Add a dividend" : "Close"}</Button> : undefined}>
      {report.dividends.length > 0 && typedTotal !== "0.00" ? <Notice tone="info">This list is used instead of the {formatMoney(typedTotal)} of imputation credits typed for the year.</Notice> : null}
      {report.dividends.length > 0 ? (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackOnPhone}`}>
            <thead>
              <tr>
                <th>Dividend</th>
                <th className={ui.num}>Cash</th>
                <th className={ui.num}>Credits</th>
                <th className={ui.num}>RWT</th>
                <th className={ui.num}>Full dividend</th>
                <th>In income already</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {report.dividends.map((entry) => (
                <tr key={entry.id}>
                  <td data-label="Dividend">
                    {entry.company} <span className={ui.muted}>{formatDate(entry.paidOn)}</span>
                  </td>
                  <td data-label="Cash" className={ui.num}><Money value={entry.netReceived} /></td>
                  <td data-label="Credits" className={ui.num}>
                    <Money value={entry.imputationCredit} />
                    {entry.overLimit ? <div><Badge tone="amber">{`Most allowed ${formatMoney(entry.claimable)}`}</Badge></div> : null}
                  </td>
                  <td data-label="RWT" className={ui.num}><Money value={entry.rwt} blankZero /></td>
                  <td data-label="Full dividend" className={ui.num}><Money value={entry.full} /></td>
                  <td data-label="In income already">{DIVIDEND_BOOKED_LABELS[entry.booked]}</td>
                  <td>
                    <button type="button" className={ui.linkButton} onClick={() => void remove(entry.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {found.length > 0 ? (
        <>
          <h3>Found in the books</h3>
          <ul>
            {found.map((entry) => (
              <li key={entry.key}>
                {formatDate(entry.paidOn)} {entry.company} {entry.amount ? <Money value={entry.amount} /> : null}
                {entry.imputationCredit ? <span className={ui.muted}> credits {formatMoney(entry.imputationCredit)}</span> : null}{" "}
                <button type="button" className={ui.linkButton} onClick={() => {
                  setForm(fromFound(entry));
                  setOpen(true);
                }}>
                  Use
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {open ? (
      <form onSubmit={add}>
        <div className={ui.grid}>
          <Field label="Date paid">
            <DateInput value={form.paidOn} onChange={(event) => set({ paidOn: event.target.value })} required />
          </Field>
          <Field label="Company">
            <input value={form.company} maxLength={100} onChange={(event) => set({ company: event.target.value })} required />
          </Field>
          <Field label="Cash received">
            <input inputMode="decimal" value={form.netReceived} onChange={(event) => set({ netReceived: event.target.value })} required />
          </Field>
          <Field label="Imputation credits">
            <input inputMode="decimal" value={form.imputationCredit} onChange={(event) => set({ imputationCredit: event.target.value })} />
          </Field>
          <Field label="RWT">
            <input inputMode="decimal" value={form.rwt} onChange={(event) => set({ rwt: event.target.value })} />
          </Field>
          <Field label="What's in income already?" hint="In the books, other income or adjustments.">
            <select value={form.booked} onChange={(event) => set({ booked: event.target.value as DividendBooked | "" })} required>
              <option value="">Choose…</option>
              {DIVIDEND_BOOKED.map((value) => (
                <option key={value} value={value}>
                  {DIVIDEND_BOOKED_LABELS[value]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Button type="submit" size="small">
          Add dividend
        </Button>
      </form>
      ) : null}
      {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
    </Card>
  );
}
