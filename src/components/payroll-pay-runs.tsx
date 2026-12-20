"use client";

import { InfoTip, InfoPara } from "@/components/info-tip";
import { DateInput } from "@/components/date-input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Money } from "@/components/books";
import { useApiData } from "@/components/hooks";
import { PAY_FREQUENCY_LABELS } from "@/components/payroll-groups";
import { PayRunPaydayFilingCard } from "@/components/payroll-payday-filing";
import { PayRunBankFileCard, PayRunPayslips } from "@/components/payroll-p5";
import { datesAfterPayGroupChange, type PayRunDateAnswers } from "@/components/payroll-form-rules";
import { PayRunWagePayments } from "@/components/payroll-payments";
import { Badge, Button, Card, Empty, Field, Notice, Stat, ui } from "@/components/ui";
import { api, errorMessage, newIdempotencyKey } from "@/lib/client/api";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { addDays } from "@/lib/financial-year";
import type { PayGroup } from "@/lib/payroll/groups";
import { payPeriodEnd } from "@/lib/payroll/pay-calculation";
import type { PayItem } from "@/lib/payroll/pay-items";
import type { PayRate } from "@/lib/payroll/pay-rates";
import type { PayRun, PayRunEmployee, PayRunPosting, PayRunStatus, PayRunSummary, PayRunTotals } from "@/lib/payroll/pay-runs";
import styles from "./payroll-employees.module.css";
import { useConfirm } from "@/components/confirm-dialog";
import { useModules } from "@/components/modules";

const STATUS: Record<PayRunStatus, { label: string; tone: "amber" | "green" | "neutral" }> = {
  draft: { label: "Draft", tone: "amber" },
  approved: { label: "Approved", tone: "green" },
  voided: { label: "Voided", tone: "neutral" },
};

function StatusBadge({ status }: { status: PayRunStatus }) {
  return <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>;
}

/** The figures shown for one person or the whole run (PRUN1). */
const FIGURES: Array<[keyof PayRunTotals, string]> = [
  ["gross", "Gross"],
  ["paye", "PAYE (incl. ACC levy)"],
  ["studentLoan", "Student loan"],
  ["kiwiSaverEmployee", "KiwiSaver (employee)"],
  ["deductions", "After-tax deductions"],
  ["netPay", "Net pay"],
  ["kiwiSaverEmployer", "KiwiSaver (employer)"],
  ["esct", "ESCT"],
  ["employerCost", "Employer cost"],
];

function Figures({ figures }: { figures: PayRunTotals }) {
  return (
    <div className={ui.tableWrap}>
      <table>
        <tbody>
          {FIGURES.map(([field, label]) => (
            <tr key={field}>
              <th scope="row">{label}</th>
              <td className={ui.num}>{formatMoney(figures[field])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Payroll › Pay runs: start a draft and list the runs (PRUN1). */
export function PayRunList({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const groups = useApiData<{ payGroups: PayGroup[] }>("/api/payroll/groups", { organisationId });
  const runs = useApiData<{ payRuns: PayRunSummary[] }>("/api/payroll/pay-runs", { organisationId });
  const [payGroupId, setPayGroupId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [payDate, setPayDate] = useState("");
  const [suggestedDates, setSuggestedDates] = useState<PayRunDateAnswers | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | PayRunStatus>("all");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const payGroups = groups.data?.payGroups ?? [];
  const allRuns = runs.data?.payRuns ?? [];
  const selectedGroup = payGroups.find((group) => group.id === payGroupId) ?? null;

  const suggestDates = (groupId: string) => {
    setPayGroupId(groupId);
    const group = payGroups.find((entry) => entry.id === groupId);
    const latest = group
      ? allRuns
          .filter((run) => run.payGroupId === groupId && run.status !== "voided")
          .sort((a, b) => (a.periodEnd < b.periodEnd ? 1 : -1))[0]
      : undefined;
    let suggestion: PayRunDateAnswers | null = null;
    if (group && latest) {
      const nextStart = addDays(latest.periodEnd, 1);
      try {
        suggestion = { periodStart: nextStart, payDate: payPeriodEnd(nextStart, group.payFrequency) };
      } catch {
        suggestion = { periodStart: nextStart, payDate: nextStart };
      }
    }
    // A group with no earlier pay run mustn't keep the dates suggested for the last group.
    const next = datesAfterPayGroupChange({ periodStart, payDate }, suggestedDates, suggestion);
    setPeriodStart(next.periodStart);
    setPayDate(next.payDate);
    setSuggestedDates(suggestion);
  };

  let computedEnd: string | null = null;
  if (selectedGroup && periodStart) {
    try {
      computedEnd = payPeriodEnd(periodStart, selectedGroup.payFrequency);
    } catch {
      computedEnd = null;
    }
  }

  const draftCount = allRuns.filter((run) => run.status === "draft").length;
  const approvedCount = allRuns.filter((run) => run.status === "approved").length;
  const voidedCount = allRuns.filter((run) => run.status === "voided").length;
  const visibleRuns = statusFilter === "all" ? allRuns : allRuns.filter((run) => run.status === statusFilter);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const result = await api<{ payRun: PayRun }>("/api/payroll/pay-runs", {
        method: "POST",
        body: { organisationId, idempotencyKey: newIdempotencyKey("pay-run"), payGroupId, periodStart, payDate },
      });
      router.push(`/operations/payroll/pay-runs/${result.payRun.id}`);
    } catch (cause) {
      setMessage(errorMessage(cause));
      setBusy(false);
    }
  };

  return (
    <div className={styles.stack}>
      <Card title="Start a pay run">
        <form className={styles.stack} onSubmit={create}>
          <p>
            Choose a pay group to pre-fill the next pay period automatically. Tohyee adds everyone in the group who works during the period,
            with their current pay rate and approved timesheets.
          </p>
          {message ? <Notice tone="error">{message}</Notice> : null}
          <div className={ui.grid3}>
            <Field label="Pay group">
              <select required value={payGroupId} onChange={(event) => suggestDates(event.target.value)}>
                <option value="">Choose a pay group</option>
                {payGroups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name} ({PAY_FREQUENCY_LABELS[group.payFrequency].toLowerCase()})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Period starts">
              <DateInput
                required
                value={periodStart}
                onChange={(event) => {
                  const next = event.target.value;
                  setPeriodStart(next);
                  if (selectedGroup && next && !payDate) {
                    try {
                      setPayDate(payPeriodEnd(next, selectedGroup.payFrequency));
                    } catch {
                      // Leave payDate for user input.
                    }
                  }
                }}
              />
            </Field>
            <Field label="Pay date" hint="IRD's rates are picked by this date.">
              <DateInput required value={payDate} onChange={(event) => setPayDate(event.target.value)} />
            </Field>
          </div>
          {computedEnd ? (
            <p className={styles.periodPreview}>
              Pay period: <strong>{formatDate(periodStart)}</strong> to <strong>{formatDate(computedEnd)}</strong> ({PAY_FREQUENCY_LABELS[selectedGroup!.payFrequency].toLowerCase()})
            </p>
          ) : null}
          <div className={ui.actions}>
            <Button disabled={busy} type="submit">{busy ? "Creating draft…" : "Start pay run"}</Button>
          </div>
        </form>
      </Card>

      <Card title="Pay runs">
        <div className={styles.stack}>
          {runs.error ? <Notice tone="error">{runs.error}</Notice> : null}
          {allRuns.length > 0 ? (
            <div className={styles.toolbar}>
              <div className={styles.filterPills} role="group" aria-label="Filter pay runs by status">
                {(
                  [
                    ["all", `All (${allRuns.length})`],
                    ["draft", `Draft (${draftCount})`],
                    ["approved", `Approved (${approvedCount})`],
                    ["voided", `Voided (${voidedCount})`],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    className={`${styles.filterPill} ${statusFilter === value ? styles.filterPillActive : ""}`}
                    type="button"
                    onClick={() => setStatusFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {runs.loading ? <Empty>Loading…</Empty> : visibleRuns.length ? (
            <div className={ui.tableWrap}>
              <table className={ui.stackOnPhone}>
                <thead><tr><th>Pay run</th><th>Pay group</th><th>Period</th><th>Pay date</th><th>Employees</th><th>Status</th></tr></thead>
                <tbody>
                  {visibleRuns.map((run) => (
                    <tr key={run.id}>
                      <td data-label="Pay run"><Link href={`/operations/payroll/pay-runs/${run.id}`}><strong>{run.reference}</strong></Link></td>
                      <td data-label="Pay group">{run.payGroupName}</td>
                      <td data-label="Period">{formatDate(run.periodStart)} to {formatDate(run.periodEnd)}</td>
                      <td data-label="Pay date">{formatDate(run.payDate)}</td>
                      <td data-label="Employees">{run.employeeCount}</td>
                      <td data-label="Status"><StatusBadge status={run.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>{statusFilter === "all" ? "No pay runs yet." : `No ${statusFilter} pay runs.`}</Empty>}
        </div>
      </Card>
    </div>
  );
}

type DraftLine = { payItemId: string; quantity: string; rate: string; amount: string; description: string; regular: boolean | null };

/** Pay item kinds Tohyee works out from leave (P8): never typed. */
const LEAVE_KINDS = new Set([
  "annual_leave",
  "sick_leave",
  "bereavement_leave",
  "family_violence_leave",
  "public_holiday",
  "public_holiday_worked",
  "alternative_holiday",
  "annual_leave_cash_up",
  "alternative_holiday_payout",
]);

/**
 * Typed lines (and, unless the usual pay stays Tohyee's, the usual pay):
 * back pay worked out from pay rate history (XP10) and leave Tohyee worked
 * out (P8) aren't edited here.
 */
function draftLines(employee: PayRunEmployee, keepUsualPay: boolean): DraftLine[] {
  return employee.lines
    .filter((line) => line.backPayForPayRunId === null && line.source !== "leave" && (line.source === "typed" || !keepUsualPay))
    .map((line) => ({
      payItemId: line.payItemId,
      quantity: line.quantity ?? "",
      rate: line.quantity === null ? "" : line.rate ?? "",
      amount: line.quantity === null ? line.amount : "",
      description: line.description ?? "",
      regular: line.regular,
    }));
}

const SOURCE_LABELS: Record<string, string> = { usual_pay: "Usual week", leave: "Leave" };

/** A leave line's dates and units, for the table. */
function leaveDetail(line: PayRunEmployee["lines"][number]): string {
  const leave = line.leave;
  if (!leave) return "";
  const parts: string[] = [];
  if (leave.units && leave.hours) parts.push(`${leave.units} ${["annual", "cash_up"].includes(leave.type) ? "weeks" : "days"}, ${leave.hours} h`);
  else if (leave.hours) parts.push(`${leave.hours} h`);
  if (leave.inAdvance) parts.push("in advance");
  return parts.join(" · ");
}

function EmployeePay({
  organisationId,
  run,
  employee,
  payItems,
  onChanged,
}: {
  organisationId: string;
  run: PayRun;
  employee: PayRunEmployee;
  payItems: PayItem[];
  onChanged: (message: string, payRun?: PayRun) => void;
}) {
  const confirm = useConfirm();
  const editable = run.status === "draft";
  const hasUsualPay = employee.lines.some((line) => line.source === "usual_pay");
  const [keepUsualPay, setKeepUsualPay] = useState(hasUsualPay);
  const [lines, setLines] = useState<DraftLine[]>(() => draftLines(employee, hasUsualPay));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const used = new Set(employee.lines.map((line) => line.payItemId));
  const choices = payItems.filter(
    (item) => item.category !== "employer_contribution" && !LEAVE_KINDS.has(item.kind) && (!item.isArchived || used.has(item.id)),
  );

  const change = (index: number, field: keyof DraftLine, value: string) =>
    setLines((current) => current.map((line, at) => (at === index ? { ...line, [field]: value } : line)));

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = {
        organisationId,
        keepUsualPay: hasUsualPay && keepUsualPay,
        lines: lines.map((line) => ({
          payItemId: line.payItemId,
          ...(line.quantity.trim() ? { quantity: line.quantity.trim(), rate: line.rate.trim() || null } : { amount: line.amount.trim() }),
          description: line.description.trim() || null,
          ...(line.regular === null ? {} : { regular: line.regular }),
        })),
      };
      const result = await api<{ payRun: PayRun }>(`/api/payroll/pay-runs/${run.id}/employees/${employee.employeeId}`, { method: "PUT", body });
      setEditing(false);
      onChanged(`${employee.name}'s pay saved.`, result.payRun);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await confirm(`Leave ${employee.name} out of ${run.reference}? You can't add them back to this draft.`))) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ payRun: PayRun }>(`/api/payroll/pay-runs/${run.id}/employees/${employee.employeeId}`, {
        method: "DELETE",
        query: { organisationId },
      });
      onChanged(`${employee.name} left out of ${run.reference}.`, result.payRun);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  };

  const backPayLines = employee.lines.filter((line) => line.backPayForPayRunId !== null);
  const removeBackPay = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ payRun: PayRun }>(`/api/payroll/pay-runs/${run.id}/employees/${employee.employeeId}/back-pay`, {
        method: "DELETE",
        query: { organisationId },
      });
      onChanged(`Back pay taken off ${employee.name}'s pay.`, result.payRun);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const kiwiSaver =
    employee.kiwiSaverStatus === "enrolled"
      ? `KiwiSaver ${employee.kiwiSaverEmployeeRate}% / employer ${employee.kiwiSaverEmployerRate}%${employee.esctRate ? `, ESCT ${employee.esctRate}%` : ""}`
      : "Not in KiwiSaver";

  return (
    <Card
      title={employee.name}
      description={`Tax code ${employee.taxCode} · ${kiwiSaver}${employee.hourlyRate ? ` · $${employee.hourlyRate} an hour` : ""}`}
      actions={
        <div className={ui.actions}>
          {employee.pay ? <Badge tone="green">Net {formatMoney(employee.pay.netPay)}</Badge> : null}
          {editable && !editing ? (
            <>
              <Button disabled={busy} size="small" variant="secondary" onClick={() => setEditing(true)}>Edit pay</Button>
              <Button disabled={busy} size="small" variant="secondary" onClick={() => void remove()}>Leave out</Button>
            </>
          ) : null}
        </div>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {employee.problem ? <Notice tone="warning">{employee.problem}</Notice> : null}
      {employee.notes.map((note) => <Notice key={note}>{note}</Notice>)}
      {employee.timesheets ? (
        <p className={ui.muted}>
          {employee.timesheets.count} approved timesheet{employee.timesheets.count === 1 ? "" : "s"} ({employee.timesheets.hours} h) cover{" "}
          {employee.timesheets.coveredDays} of {employee.timesheets.periodDays} days: costs for those days follow the timesheets
          {employee.timesheets.allDaysCovered ? "" : ", the rest the default cost allocation"}.
          {run.status === "draft" ? " Worked out again when the pay run is approved." : ""}
        </p>
      ) : null}
      {editing ? (
        <form className={styles.stack} onSubmit={save}>
          {hasUsualPay ? (
            <label className={ui.checkbox}>
              <input
                checked={keepUsualPay}
                type="checkbox"
                onChange={(event) => {
                  setKeepUsualPay(event.target.checked);
                  setLines(draftLines(employee, event.target.checked));
                }}
              />
              Keep the usual pay from the usual week (Tohyee takes leave and public holidays off it). Untick to change it by hand.
            </label>
          ) : null}
          {lines.map((line, index) => (
            <div className={ui.grid4} key={index}>
              <Field label="Pay item">
                <select required value={line.payItemId} onChange={(event) => change(index, "payItemId", event.target.value)}>
                  <option value="">Choose a pay item</option>
                  {choices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </Field>
              <Field label="Hours" hint="Or leave blank and give an amount.">
                <input inputMode="decimal" value={line.quantity} onChange={(event) => change(index, "quantity", event.target.value)} />
              </Field>
              {line.quantity.trim() ? (
                <Field label="Rate" hint="Blank uses the hourly rate.">
                  <input inputMode="decimal" value={line.rate} onChange={(event) => change(index, "rate", event.target.value)} />
                </Field>
              ) : (
                <Field label="Amount">
                  <input inputMode="decimal" value={line.amount} onChange={(event) => change(index, "amount", event.target.value)} />
                </Field>
              )}
              <Field label="Description">
                <input maxLength={200} value={line.description} onChange={(event) => change(index, "description", event.target.value)} />
              </Field>
              {["overtime", "allowance"].includes(payItems.find((item) => item.id === line.payItemId)?.kind ?? "") ? (
                <label className={ui.checkbox}>
                  <input
                    checked={line.regular ?? false}
                    type="checkbox"
                    onChange={(event) => setLines((current) => current.map((entry, at) => (at === index ? { ...entry, regular: event.target.checked } : entry)))}
                  />
                  A regular part of pay (holiday pay)
                </label>
              ) : null}
              <div className={ui.actions}>
                <Button size="small" variant="secondary" onClick={() => setLines((current) => current.filter((_, at) => at !== index))}>
                  Remove line
                </Button>
              </div>
            </div>
          ))}
          {backPayLines.length ? (
            <p className={ui.muted}>
              Back pay worked out from the pay rate history ({backPayLines.length} line{backPayLines.length === 1 ? "" : "s"}) stays as it is.
            </p>
          ) : null}
          <div className={ui.actions}>
            <Button
              variant="secondary"
              onClick={() => setLines((current) => [...current, { payItemId: "", quantity: "", rate: "", amount: "", description: "", regular: null }])}
            >
              Add line
            </Button>
            <Button disabled={busy} type="submit">Save and calculate</Button>
            <Button
              disabled={busy}
              variant="secondary"
              onClick={() => {
                setLines(draftLines(employee, keepUsualPay));
                setEditing(false);
                setError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : employee.lines.length ? (
        <div className={ui.tableWrap}>
          <table className={ui.stackOnPhone}>
            <thead><tr><th>Pay item</th><th>Hours</th><th>Rate</th><th>Amount</th></tr></thead>
            <tbody>
              {employee.lines.map((line) => (
                <tr key={line.lineNumber}>
                  <td data-label="Pay item">
                    {line.payItemName}
                    {line.source !== "typed" ? <> <Badge tone={line.source === "leave" ? "blue" : "neutral"}>{SOURCE_LABELS[line.source]}</Badge></> : null}
                    {line.description ? <span className={ui.muted}> · {line.description}</span> : null}
                    {line.leave ? <span className={ui.muted}> {leaveDetail(line) ? `(${leaveDetail(line)})` : ""}</span> : null}
                  </td>
                  <td data-label="Hours" className={ui.num}>{line.quantity ?? ""}</td>
                  <td data-label="Rate" className={ui.num}>{line.rate ?? ""}</td>
                  <td data-label="Amount">
                    {line.category === "deduction" ? "−" : ""}
                    <Money value={line.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>No earnings yet.</Empty>}
      {editable && !editing ? <PublicHolidayDecision organisationId={organisationId} run={run} employee={employee} onChanged={onChanged} /> : null}
      {editable && !editing ? (
        <BackPay
          organisationId={organisationId}
          run={run}
          employee={employee}
          payItems={payItems}
          hasBackPay={backPayLines.length > 0}
          busy={busy}
          onRemove={() => void removeBackPay()}
          onChanged={onChanged}
        />
      ) : null}
      {employee.pay ? <Figures figures={employee.pay} /> : null}
    </Card>
  );
}

/**
 * Records whether a public holiday in the period would otherwise have been a
 * working day for the employee and the hours worked on it, then works the draft's leave out again.
 */
function PublicHolidayDecision({
  organisationId,
  run,
  employee,
  onChanged,
}: {
  organisationId: string;
  run: PayRun;
  employee: PayRunEmployee;
  onChanged: (message: string, payRun?: PayRun) => void;
}) {
  const [open, setOpen] = useState(false);
  const [holidayDate, setHolidayDate] = useState(run.periodStart);
  const [otherwiseWorking, setOtherwiseWorking] = useState("true");
  const [hoursWorked, setHoursWorked] = useState("");
  const [penal, setPenal] = useState("");
  const [extra, setExtra] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const suggestion = employee.problem?.match(/Tohyee suggests (yes|no): ([^)]+)\)/);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api("/api/payroll/leave/public-holidays", {
        method: "POST",
        body: {
          organisationId,
          employeeId: employee.employeeId,
          holidayDate,
          otherwiseWorking: otherwiseWorking === "true",
          hoursWorked: hoursWorked.trim() || null,
          penalHourlyRate: penal.trim() || null,
          extraAmount: extra.trim() || null,
          suggestion: suggestion ? suggestion[2] : null,
        },
      });
      const result = await api<{ payRun: PayRun }>(`/api/payroll/pay-runs/${run.id}`, { query: { organisationId } });
      setOpen(false);
      onChanged(`Public holiday decision recorded for ${employee.name}.`, result.payRun);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <div className={ui.actions}>
        <Button size="small" variant="secondary" onClick={() => setOpen(true)}>Public holiday…</Button>
      </div>
    );
  }
  return (
    <form className={styles.stack} onSubmit={save}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={ui.muted}>
        Whether a public holiday would otherwise have been a working day for {employee.name}, and any hours worked on it. The decision is recorded with who made it.
        {suggestion ? ` Tohyee suggests ${suggestion[1]}: ${suggestion[2]}.` : ""} That suggestion only looks at recent weeks: weigh the other factors too.{" "}
        <InfoTip label="Public holidays">
          <InfoPara>Otherwise a working day: s 12. Hours worked on it: s 50 (time and a half, and an alternative holiday if it would otherwise have been a working day).</InfoPara>
          <InfoPara>Also weigh the employment agreement, rosters, whether they work only when work is available, what you both reasonably expected, and whether they&apos;d have
        worked but for the holiday (s 12(3)). Employment NZ: you can&apos;t rely on one factor alone.</InfoPara>
        </InfoTip>
      </p>
      <div className={ui.grid4}>
        <Field label="Public holiday">
          <DateInput required min={run.periodStart} max={run.periodEnd} value={holidayDate} onChange={(event) => setHolidayDate(event.target.value)} />
        </Field>
        <Field label="Would otherwise be a working day">
          <select value={otherwiseWorking} onChange={(event) => setOtherwiseWorking(event.target.value)}>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </Field>
        <Field label="Hours worked" hint="Blank if not worked.">
          <input inputMode="decimal" value={hoursWorked} onChange={(event) => setHoursWorked(event.target.value)} />
        </Field>
        <Field label="Penal rate an hour" hint="Only if the agreement has one (s 50(1)(b)).">
          <input inputMode="decimal" value={penal} onChange={(event) => setPenal(event.target.value)} />
        </Field>
        <Field label="Extra under the agreement" hint="Typed, for working part of the day.">
          <input inputMode="decimal" value={extra} onChange={(event) => setExtra(event.target.value)} />
        </Field>
      </div>
      <div className={ui.actions}>
        <Button disabled={saving} type="submit">Record decision</Button>
        <Button disabled={saving} variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}

/** Adds back pay for approved pay periods from a pay rate in the employee's history (XP10). */
function BackPay({
  organisationId,
  run,
  employee,
  payItems,
  hasBackPay,
  busy,
  onRemove,
  onChanged,
}: {
  organisationId: string;
  run: PayRun;
  employee: PayRunEmployee;
  payItems: PayItem[];
  hasBackPay: boolean;
  busy: boolean;
  onRemove: () => void;
  onChanged: (message: string, payRun?: PayRun) => void;
}) {
  const [open, setOpen] = useState(false);
  const [payItemId, setPayItemId] = useState("");
  const [payRateId, setPayRateId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backPayItems = payItems.filter((item) => item.kind === "back_pay" && !item.isArchived);
  const rates = useApiData<{ payRates: PayRate[] }>(open ? `/api/payroll/employees/${employee.employeeId}/pay-rates` : null, { organisationId });
  const earlier = (rates.data?.payRates ?? []).filter((rate) => rate.effectiveFrom < run.periodStart);

  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const result = await api<{ payRun: PayRun }>(`/api/payroll/pay-runs/${run.id}/employees/${employee.employeeId}/back-pay`, {
        method: "POST",
        body: { organisationId, payItemId, payRateId },
      });
      setOpen(false);
      onChanged(`Back pay added to ${employee.name}'s pay.`, result.payRun);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <div className={ui.actions}>
        <Button disabled={busy} size="small" variant="secondary" onClick={() => setOpen(true)}>Add back pay</Button>
        {hasBackPay ? <Button disabled={busy} size="small" variant="secondary" onClick={onRemove}>Remove back pay</Button> : null}
      </div>
    );
  }
  return (
    <form className={styles.stack} onSubmit={add}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={ui.muted}>
        Back pay for approved pay periods paid at less than a pay rate in {employee.name}&apos;s history. It&apos;s taxed as an extra pay.
        Add the new pay rate under Employees first.
      </p>
      {backPayItems.length === 0 ? <Notice tone="warning">Add a pay item of the kind Back pay under Payroll › Pay items first.</Notice> : null}
      <div className={ui.grid4}>
        <Field label="Pay item">
          <select required value={payItemId} onChange={(event) => setPayItemId(event.target.value)}>
            <option value="">Choose</option>
            {backPayItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>
        <Field label="Pay rate">
          <select required value={payRateId} onChange={(event) => setPayRateId(event.target.value)}>
            <option value="">Choose</option>
            {earlier.map((rate) => (
              <option key={rate.id} value={rate.id}>
                From {formatDate(rate.effectiveFrom)}: {rate.payBasis === "salary" ? `$${formatMoney(rate.annualSalary)} a year` : `$${formatMoney(rate.hourlyRate)} an hour`}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className={ui.actions}>
        <Button disabled={saving || busy} type="submit">Add back pay</Button>
        <Button disabled={saving} variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}

/** One pay run: the per-employee breakdown, then approve or void (PRUN1-PRUN11). */
export function PayRunView({ organisationId, payRunId }: { organisationId: string; payRunId: string }) {
  const confirm = useConfirm();
  // With Accounting off, payroll is on its own: nothing posts and no payments are recorded (PAO3, PAO6).
  const modules = useModules(organisationId);
  const accountingOn = modules?.accounting !== false;
  const router = useRouter();
  const loaded = useApiData<{ payRun: PayRun }>(`/api/payroll/pay-runs/${payRunId}`, { organisationId });
  const items = useApiData<{ payItems: PayItem[] }>("/api/payroll/pay-items", { organisationId, includeArchived: "true" });
  const [updated, setUpdated] = useState<PayRun | null>(null);
  const run = updated ?? loaded.data?.payRun ?? null;
  const postings = useApiData<{ postings: PayRunPosting[] }>(
    run && run.status !== "draft" ? `/api/payroll/pay-runs/${payRunId}/postings` : null,
    { organisationId },
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [voidDate, setVoidDate] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");

  if (loaded.loading) return <Empty>Loading…</Empty>;
  if (loaded.error) return <Notice tone="error">{loaded.error}</Notice>;
  if (!run) return <Empty>That pay run wasn&apos;t found.</Empty>;

  const act = async (work: () => Promise<{ payRun: PayRun }>, success: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await work();
      setUpdated(result.payRun);
      setMessage({ tone: "success", text: success });
    } catch (cause) {
      setMessage({ tone: "error", text: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  };

  const approve = async () => {
    const posts = accountingOn
      ? `This posts its journal dated ${formatDate(run.payDate)}.`
      : "Accounting is off, so nothing posts to the books, now or if Accounting is turned on later.";
    if (!(await confirm(`Approve ${run.reference}? ${posts} It can't be changed afterwards, only voided.`))) return;
    void act(
      () => api(`/api/payroll/pay-runs/${run.id}/approve`, { method: "POST", body: { organisationId, idempotencyKey: newIdempotencyKey("pay-run-approve") } }),
      accountingOn ? `${run.reference} approved and its journal posted.` : `${run.reference} approved.`,
    );
  };

  const voidRun = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reverses = run.inBooks ? `This posts a reversing journal dated ${formatDate(voidDate)}.` : "It was approved without the books, so nothing posts.";
    if (!(await confirm(`Void ${run.reference}? ${reverses}`))) return;
    void act(
      () =>
        api(`/api/payroll/pay-runs/${run.id}/void`, {
          method: "POST",
          body: { organisationId, idempotencyKey: newIdempotencyKey("pay-run-void"), voidDate },
        }),
      `${run.reference} voided.`,
    );
  };

  const remove = async () => {
    if (!(await confirm(`Delete the draft ${run.reference}? Nothing has been posted.`))) return;
    setBusy(true);
    try {
      await api(`/api/payroll/pay-runs/${run.id}`, { method: "DELETE", query: { organisationId } });
      router.push("/operations/payroll/pay-runs");
    } catch (cause) {
      setMessage({ tone: "error", text: errorMessage(cause) });
      setBusy(false);
    }
  };

  const blockedBySelf = run.status === "draft" && run.approverMustDiffer && run.preparedByMe;
  const payItems = items.data?.payItems ?? [];
  const empQuery = employeeSearch.trim().toLowerCase();
  const visibleEmployees = empQuery
    ? run.employees.filter((employee) => employee.name.toLowerCase().includes(empQuery) || employee.taxCode.toLowerCase().includes(empQuery))
    : run.employees;

  return (
    <div className={styles.stack}>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <Card
        title={`${run.reference} · ${run.payGroupName}`}
        description={`${PAY_FREQUENCY_LABELS[run.payFrequency]} · ${formatDate(run.periodStart)} to ${formatDate(run.periodEnd)} · paid ${formatDate(run.payDate)}`}
        actions={
          <>
            {run.status !== "draft" && !run.inBooks ? <Badge>Not in the books</Badge> : null} <StatusBadge status={run.status} />
          </>
        }
      >
        <div className={ui.statRow}>
          <Stat label="Gross" value={formatMoney(run.totals.gross)} />
          <Stat label="Net pay" value={formatMoney(run.totals.netPay)} />
          <Stat label="Employer cost" value={formatMoney(run.totals.employerCost)} />
          <Stat label="Employees" value={run.employees.length} />
        </div>
        <p className={ui.muted}>
          Prepared by {run.createdByEmail}
          {run.approvedByEmail ? ` · approved by ${run.approvedByEmail} on ${formatDateTime(run.approvedAt)}` : ""}
          {run.voidedByEmail ? ` · voided by ${run.voidedByEmail}, dated ${formatDate(run.voidDate)}` : ""}
        </p>
        {run.approvalJournalId ? (
          <p>
            <Link href={`/operations/ledger-journals?journal=${run.approvalJournalId}`}>Its journal</Link>
            {run.voidJournalId ? (
              <>
                {" "}
                · <Link href={`/operations/ledger-journals?journal=${run.voidJournalId}`}>Void journal</Link>
              </>
            ) : null}
          </p>
        ) : null}
        {run.status === "approved" ? (
          <nav aria-label="Pay run steps" className={styles.stepBar}>
            <a className={styles.stepLink} href="#payday-filing">1. Payday filing</a>
            <a className={styles.stepLink} href="#bank-file">2. Bank file</a>
            {accountingOn ? <a className={styles.stepLink} href="#wage-payments">3. Wage payments</a> : null}
            <a className={styles.stepLink} href="#payslips">{accountingOn ? "4" : "3"}. Payslips</a>
            <a className={styles.stepLink} href="#employees">{accountingOn ? "5" : "4"}. Employees</a>
            <a className={styles.stepLink} href="#cost-allocation">{accountingOn ? "6" : "5"}. Cost allocation</a>
          </nav>
        ) : null}
        {run.status === "draft" ? (
          <>
            {run.problemCount ? (
              <Notice tone="warning">
                {run.problemCount === 1 ? "One person's pay can't be calculated" : `${run.problemCount} people's pay can't be calculated`}. Fix it
                before approving.
              </Notice>
            ) : null}
            {blockedBySelf ? <Notice tone="info">You prepared this pay run, so someone else must approve it.</Notice> : null}
            <div className={ui.actions}>
              <Button disabled={busy || run.problemCount > 0 || blockedBySelf || run.employees.length === 0} onClick={approve}>
                Approve and post
              </Button>
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() =>
                  void act(
                    () => api(`/api/payroll/pay-runs/${run.id}/leave`, { method: "POST", body: { organisationId } }),
                    "Leave worked out again from the bookings, public holidays and earlier pay runs.",
                  )
                }
              >
                Update leave
              </Button>
              <Button disabled={busy} variant="danger" onClick={() => void remove()}>Delete draft</Button>
            </div>
            <p className={ui.muted}>
              Leave (Payroll › Leave) is worked out when the draft is made and whenever a booking or decision changes; approving works it out
              again and stops if it changed.
            </p>
          </>
        ) : null}
        {run.status === "approved" ? (
          <details className={styles.dangerDisclosure}>
            <summary>Void this pay run…</summary>
            <form className={styles.disclosureBody} onSubmit={voidRun}>
              <div className={ui.grid2}>
                <Field label="Void date" hint="The reversing journal's date. It can't be before the pay date or in a locked period. Void its wage and IRD payments first.">
                  <DateInput min={run.payDate} required value={voidDate} onChange={(event) => setVoidDate(event.target.value)} />
                </Field>
              </div>
              <div className={ui.actions}>
                <Button disabled={busy} type="submit" variant="danger">Void pay run</Button>
              </div>
            </form>
          </details>
        ) : null}
      </Card>

      {run.status === "approved" ? <div id="payday-filing"><PayRunPaydayFilingCard key={`${run.id}:payday-filing`} organisationId={organisationId} payRunId={run.id} /></div> : null}
      {run.status === "approved" ? <div id="bank-file"><PayRunBankFileCard key={`${run.id}:bank-file`} organisationId={organisationId} payRunId={run.id} payDate={run.payDate} /></div> : null}

      {run.status !== "draft" && accountingOn ? <div id="wage-payments"><PayRunWagePayments key={`${run.id}:${run.status}`} organisationId={organisationId} payRunId={run.id} /></div> : null}

      {run.status === "approved" ? <div id="payslips"><PayRunPayslips key={`${run.id}:payslips`} organisationId={organisationId} payRunId={run.id} /></div> : null}

      <Card title="Totals">
        <Figures figures={run.totals} />
      </Card>

      <div id="employees" className={styles.stack}>
        {run.employees.length > 3 ? (
          <div className={styles.toolbar}>
            <input
              aria-label="Filter employees in this pay run"
              className={styles.searchInput}
              placeholder={`Filter ${run.employees.length} employees by name or tax code…`}
              type="search"
              value={employeeSearch}
              onChange={(event) => setEmployeeSearch(event.target.value)}
            />
          </div>
        ) : null}
        {visibleEmployees.map((employee) => (
          <EmployeePay
            key={`${employee.employeeId}:${JSON.stringify(employee.lines)}`}
            employee={employee}
            organisationId={organisationId}
            payItems={payItems}
            run={run}
            onChanged={(text, payRun) => {
              if (payRun) setUpdated(payRun);
              setMessage({ tone: "success", text });
            }}
          />
        ))}
        {empQuery && visibleEmployees.length === 0 ? <Empty>No employees match &quot;{employeeSearch.trim()}&quot;.</Empty> : null}
      </div>

      {run.status !== "draft" ? (
        <div id="cost-allocation">
          <Card
            title="Cost allocation"
          description={
            run.inBooks
              ? "How each person's earnings and employer KiwiSaver were split by their allocation on the pay date. Only people with payroll access see this; the journal shows totals by account and tracking."
              : "How each person's earnings and employer KiwiSaver were split by their allocation on the pay date, for payroll's reports. Only people with payroll access see this."
          }
        >
          {postings.error ? <Notice tone="error">{postings.error}</Notice> : null}
          {postings.loading ? <Empty>Loading…</Empty> : postings.data?.postings.length ? (
            <div className={ui.tableWrap}>
              <table className={ui.stackOnPhone}>
                <thead><tr><th>Employee</th><th>Pay item</th><th>Account</th><th>Journal line</th><th>Share</th><th>Amount</th></tr></thead>
                <tbody>
                  {postings.data.postings.map((posting) => (
                    <tr key={posting.postingNumber}>
                      <td data-label="Employee">{posting.employeeName}</td>
                      <td data-label="Pay item">{posting.payItemName}</td>
                      <td data-label="Account">{posting.accountCode ?? "–"}</td>
                      <td data-label="Journal line">{posting.journalLineOrder ?? "–"}</td>
                      <td data-label="Share" className={ui.num}>{posting.percentage}%</td>
                      <td data-label="Amount"><Money value={posting.amount} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty>No postings.</Empty>}
        </Card>
        </div>
      ) : null}
    </div>
  );
}
