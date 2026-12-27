"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, ui } from "@/components/ui";
import { formatDate } from "@/lib/format";
import type { PayRunStatus, PayRunSummary } from "@/lib/payroll/pay-runs";
import styles from "./payroll-pay-run-rows.module.css";

const STATUS: Record<PayRunStatus, { label: string; tone: "amber" | "green" | "neutral" }> = {
  draft: { label: "Draft", tone: "amber" },
  approved: { label: "Approved", tone: "green" },
  voided: { label: "Voided", tone: "neutral" },
};

export function StatusBadge({ status }: { status: PayRunStatus }) {
  return <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>;
}

const SHOWN = 10;

/** Pay runs, the latest 10 first. On a phone each is three short lines, with its status beside its name. */
export function PayRunRows({ runs }: { runs: PayRunSummary[] }) {
  const [shown, setShown] = useState(SHOWN);
  const more = runs.length - shown;
  return (
    <>
      <div className={ui.tableWrap}>
        <table className={`${ui.stackOnPhone} ${styles.runs}`}>
          <thead>
            <tr>
              <th>Pay run</th>
              <th>Pay group</th>
              <th>Period</th>
              <th>Pay date</th>
              <th>Employees</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {runs.slice(0, shown).map((run) => (
              <tr key={run.id}>
                <td data-cell="name">
                  <Link href={`/operations/payroll/pay-runs/${run.id}`}>
                    <strong>{run.reference}</strong>
                  </Link>
                </td>
                <td data-cell="group">{run.payGroupName}</td>
                <td data-cell="period">
                  {formatDate(run.periodStart)} to {formatDate(run.periodEnd)}
                </td>
                <td data-cell="date">
                  <span className={styles.onPhone}>Pay date </span>
                  {formatDate(run.payDate)}
                </td>
                <td data-cell="people">
                  {run.employeeCount}
                  <span className={styles.onPhone}> {run.employeeCount === 1 ? "employee" : "employees"}</span>
                </td>
                <td data-cell="status">
                  <StatusBadge status={run.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more > 0 ? (
        <div>
          <Button variant="secondary" onClick={() => setShown((count) => count + SHOWN)}>
            Show more ({more})
          </Button>
        </div>
      ) : null}
    </>
  );
}
