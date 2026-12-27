"use client";

import Link from "next/link";
import { Badge, Empty, ui } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import type { BooksCheck } from "@/lib/books-check/books-check";

/** Income and expenses that aren't like the three months before (BC8). */
export function UnusualMonth({ check }: { check: BooksCheck }) {
  if (check.unusual === null) return <Empty>{check.label} needs three earlier months in the books to compare with.</Empty>;
  if (check.unusual.length === 0) return <Empty>Income and expenses look like a usual month.</Empty>;
  const lastYear = check.unusual[0].lastYear !== null;
  return (
    <div className={ui.tableWrap}>
      <table className={`${ui.table} ${ui.stackOnPhone}`}>
        <thead><tr><th>Account</th><th className={ui.num}>{check.label}</th><th className={ui.num}>Usual month</th>{lastYear ? <th className={ui.num}>Same month last year</th> : null}<th className={ui.num}>Difference</th></tr></thead>
        <tbody>
          {check.unusual.map((account) => (
            <tr key={account.accountId}>
              <td data-label="Account"><Link href={account.href}>{account.code} {account.name}</Link></td>
              <td data-label={check.label} className={ui.num}>{formatMoney(account.month)}</td>
              <td data-label="Usual month" className={ui.num}>{formatMoney(account.usual)}</td>
              {lastYear ? <td data-label="Same month last year" className={ui.num}>{formatMoney(account.lastYear)}</td> : null}
              <td data-label="Difference" className={ui.num}>{account.difference.startsWith("-") ? "" : "+"}{formatMoney(account.difference)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const RESULTS = { warning: { label: "Needs attention", tone: "amber" }, pass: { label: "Pass", tone: "green" }, not_applicable: { label: "Not applicable", tone: "neutral" } } as const;
const ORDER = { warning: 0, pass: 1, not_applicable: 2 } as const;

/** The period close checks, the ones that need attention first (BC9). */
export function MonthEndChecks({ check }: { check: BooksCheck }) {
  const checks = [...check.checks].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return (
    <>
      <div className={ui.tableWrap}>
        <table className={`${ui.table} ${ui.stackOnPhone}`}>
          <thead><tr><th>Check</th><th>Result</th><th>Details</th></tr></thead>
          <tbody>
            {checks.map((entry) => (
              <tr key={entry.key}>
                <td data-label="Check">{entry.title}</td>
                <td data-label="Result"><Badge tone={RESULTS[entry.status].tone}>{RESULTS[entry.status].label}</Badge></td>
                <td data-label="Details">
                  {entry.summary}
                  {entry.status === "warning" && entry.fix ? <> <Link href={entry.fix.href}>{entry.fix.label}</Link></> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p><Link href="/operations/period-close">Period close</Link></p>
    </>
  );
}
