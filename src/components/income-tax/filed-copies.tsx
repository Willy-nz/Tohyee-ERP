"use client";

import { Money } from "@/components/books";
import { Card,Notice,ui } from "@/components/ui";
import { formatDate,formatDateTime,formatMoney,personName } from "@/lib/format";
import type { FiledCopy } from "@/lib/tax/income/filed-copies";
import { TREATMENT_LABELS } from "@/lib/tax/income/rules";
import type { Supported } from "@/components/income-tax/shared";

const FIGURES = [
  ["taxableIncome", "Taxable income"],
  ["tax", "Tax"],
  ["rit", "Residual income tax (RIT)"],
] as const;

function Copy({ copy }: { copy: FiledCopy }) {
  const { figures } = copy;
  return (
    <details>
      <summary>
        Accounts and assets as they were{copy.createdByEmail ? `, kept by ${personName(copy, "createdBy")}` : ""} on {formatDateTime(copy.createdAt)}
      </summary>
      <ul>
        {figures.accounts.map((account) => (
          <li key={account.accountId}>
            {account.code} {account.name}: <Money value={account.total} />, {TREATMENT_LABELS[account.treatment].toLowerCase()}
            {account.businessUsePercent ? ` ${account.businessUsePercent}%` : ""}
          </li>
        ))}
        {figures.taxAssets.map((asset) => (
          <li key={`asset-${asset.assetId}`}>
            {asset.assetNumber} {asset.name}: {asset.details!.businessUsePercent}% business use, depreciation claimed <Money value={asset.year!.depreciationClaimed} />
          </li>
        ))}
        {figures.workpaper.adjustments.map((entry, index) => (
          <li key={`adjustment-${index}`}>
            {entry.description}: <Money value={entry.amount} />
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The copies kept when the year's return was marked filed, beside today's figures (ITX76). */
export function FiledCopies({ report }: { report: Supported }) {
  if (!report.typed.returnFiledOn && report.filedCopies.length === 0) return null;
  const latest = report.filedCopies[0];
  if (!latest) {
    return (
      <Card title="As filed">
        <Notice tone="info">No copy was kept when this return was marked filed. Save the year&apos;s figures under Payments to keep one of the figures as they are now.</Notice>
      </Card>
    );
  }
  const changed = FIGURES.some(([key]) => latest.figures.workpaper[key] !== report.workpaper[key]);
  return (
    <Card title="As filed">
      {changed ? <Notice tone="warning">The books or tax settings have changed since the copy was kept, so today&apos;s figures differ from it.</Notice> : null}
      {report.filedCopies.map((copy) => (
        <div key={copy.id}>
          <p>
            Return filed {formatDate(copy.returnFiledOn)}, assessed RIT {formatMoney(copy.assessedRit)}
          </p>
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th />
                  <th className={ui.num}>Copy</th>
                  <th className={ui.num}>Today</th>
                </tr>
              </thead>
              <tbody>
                {FIGURES.map(([key, label]) => (
                  <tr key={key}>
                    <td data-label="">{label}</td>
                    <td data-label="Copy" className={ui.num}>
                      <Money value={copy.figures.workpaper[key]} />
                    </td>
                    <td data-label="Today" className={ui.num}>
                      <Money value={report.workpaper[key]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Copy copy={copy} />
        </div>
      ))}
    </Card>
  );
}
