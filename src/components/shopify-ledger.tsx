"use client";

import Link from "next/link";
import { useState } from "react";
import { DateInput } from "@/components/date-input";
import { useApiData } from "@/components/hooks";
import { Button, Field, Notice, ui } from "@/components/ui";
import { formatDate, formatMoney, todayInBrowser } from "@/lib/format";
import type { ShopifyLedger } from "@/lib/sales-platforms/shopify-ledger";

type Props = { organisationId: string; connectionId: string; start?: string; end?: string; name?: string };

export function ShopifyLedgerPanel(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>Compare Shopify payouts with the general ledger{props.name ? ` · ${props.name}` : ""}</summary>
      {open ? <Report {...props} /> : null}
    </details>
  );
}

function Report({organisationId, connectionId, start, end}: Props) {
  const [to, setTo] = useState(() => end ?? todayInBrowser());
  const [from, setFrom] = useState(start ?? to.slice(0, 8) + "01");
  const [exceptions, setExceptions] = useState(false);
  const valid = from && to && from <= to;
  const { data, error, loading, reload } = useApiData<ShopifyLedger>(
    valid ? `/api/sales-platforms/connections/${connectionId}/ledger` : null, { organisationId, from, to },
  );
  const rows = data?.rows.filter(row => !exceptions || row.issues.length > 0) ?? [];
  const clearing = data?.clearing;
  return (
    <section style={{display:"grid",gap:12,minWidth:0,marginTop:12}}>
      <div className={ui.actions} style={{justifyContent:"flex-start", flexWrap:"wrap"}}>
        <Field label="Issued from"><DateInput value={from} onChange={e=>setFrom(e.target.value)} /></Field>
        <Field label="To"><DateInput value={to} onChange={e=>setTo(e.target.value)} /></Field>
        <Button variant="secondary" onClick={reload} disabled={!valid || loading}>Refresh</Button>
      </div>
      {!valid ? <Notice>Choose a valid date range.</Notice> : null}
      {loading ? <p>Reading settlements and journals…</p> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {data ? <>
        <p>Paid payouts in {data.base} · Shopify <strong>{formatMoney(data.expected)}</strong> · Posted transfers <strong>{formatMoney(data.posted)}</strong>
          {data.excluded ? ` · ${data.excluded} unpaid or foreign currency payouts excluded from totals` : ""}
        </p>
        {clearing ? <p>Clearing account {clearing.code} · Opening {formatMoney(clearing.opening)} · Movement {formatMoney(clearing.movement)} · Closing <strong>{formatMoney(clearing.closing)}</strong></p>
          : <Notice>No clearing account selected.</Notice>}
        <p className={ui.muted}>Payouts use the latest synced details and current bank matches. Clearing includes all entries on this account by posting date, including other stores. A balance can reflect sales awaiting payout.</p>
        {!data.rows.length ? <Notice>No synced payouts issued in this period.</Notice> :
          <label className={ui.checkbox}><input type="checkbox" checked={exceptions} onChange={e=>setExceptions(e.target.checked)} />
            Show only the {data.outstanding} of {data.rows.length} needing attention</label>}
        {exceptions && data.rows.length > 0 && !rows.length ? <p>No payout exceptions found.</p> : null}
        {rows.length ? <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead><tr><th>Issued</th><th>Payout</th><th className={ui.num}>Shopify net</th><th className={ui.num}>GL ({data.base})</th><th className={ui.num}>Net less GL</th><th>Review</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.id}>
              <td>{formatDate(row.date)}</td>
              <td><details><summary>{row.id}</summary>
                {row.settlement ? <>
                  <p>Sales {formatMoney(row.settlement.grossSales)} · Refunds {formatMoney(row.settlement.refunds)} · Fees {formatMoney(row.settlement.fees)}</p>
                  <p>Adjustments {formatMoney(row.settlement.adjustments)} · Chargebacks {formatMoney(row.settlement.chargebacks)} · Reserves {formatMoney(row.settlement.reserves)} · Other {formatMoney(row.settlement.other)}</p>
                  <p>Fees, adjustments and chargebacks {formatMoney(row.expectedCosts)} {row.currency} · Posted {formatMoney(row.costs)} {data.base}</p>
                  <p>{row.settlement.orderNames.join(", ")}</p>
                </> : <p>Settlement details unavailable</p>}
              </details></td>
              <td className={ui.num}>{row.currency} {formatMoney(row.expected)}</td>
              <td className={ui.num}>{row.journalId ? <Link href={`/operations/ledger-journals?journal=${row.journalId}`}>{formatMoney(row.posted)}</Link> : "—"}</td>
              <td className={ui.num}>{row.difference === null ? "—" : formatMoney(row.difference)}</td>
              <td>{row.issues.join(" · ") || "Matched"}
                {row.matchedOn.length ? <div>Bank {row.matchedOn.map(date => formatDate(date)).join(", ")}</div> : null}
                {row.missing.length ? <div>{row.missing.join(", ")}</div> : null}
                {row.reason ? <div>{row.reason}</div> : null}
              </td>
            </tr>)}</tbody>
          </table>
        </div> : null}
      </> : null}
    </section>
  );
}
