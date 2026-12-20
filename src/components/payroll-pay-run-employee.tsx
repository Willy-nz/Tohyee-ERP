"use client";

import { useConfirm } from "@/components/confirm-dialog";
import { DateInput } from "@/components/date-input";
import { useApiData } from "@/components/hooks";
import { InfoPara, InfoTip } from "@/components/info-tip";
import { MoreMenu } from "@/components/more-menu";
import { Money } from "@/components/books";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatMoney } from "@/lib/format";
import type { PayItem } from "@/lib/payroll/pay-items";
import type { PayRate } from "@/lib/payroll/pay-rates";
import type { PayRun, PayRunEmployee, PayRunTotals } from "@/lib/payroll/pay-runs";
import { type FormEvent, useState } from "react";
import styles from "./payroll-employees.module.css";

/** The figures shown for one person or the whole run (PRUN1). */
export const PAY_RUN_FIGURES: Array<[keyof PayRunTotals, string]> = [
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

export function PayRunFigures({ figures }: { figures: PayRunTotals }) {
  return (
    <div className={ui.tableWrap}>
      <table>
        <tbody>
          {PAY_RUN_FIGURES.map(([field, label]) => (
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

export function EmployeePay({
  organisationId,
  run,
  employee,
  payItems,
  defaultExpanded = true,
  onChanged,
}: {
  organisationId: string;
  run: PayRun;
  employee: PayRunEmployee;
  payItems: PayItem[];
  defaultExpanded?: boolean;
  onChanged: (message: string, payRun?: PayRun) => void;
}) {
  const confirm = useConfirm();
  const editable = run.status === "draft";
  const hasUsualPay = employee.lines.some((line) => line.source === "usual_pay");
  const [keepUsualPay, setKeepUsualPay] = useState(hasUsualPay);
  const [lines, setLines] = useState<DraftLine[]>(() => draftLines(employee, hasUsualPay));
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(defaultExpanded || Boolean(employee.problem) || employee.notes.length > 0);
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
      description={`Tax code ${employee.taxCode} · ${kiwiSaver}${employee.hourlyRate ? ` · $${employee.hourlyRate} / hr` : ""}`}
      actions={
        <div className={ui.actions}>
          {employee.pay ? <Badge tone="green">Net {formatMoney(employee.pay.netPay)}</Badge> : null}
          {!editing ? (
            <Button size="small" variant="secondary" onClick={() => setExpanded((open) => !open)}>
              {expanded ? "Hide breakdown" : "Show breakdown"}
            </Button>
          ) : null}
          {editable && !editing ? (
            <>
              <Button
                disabled={busy}
                size="small"
                variant="secondary"
                onClick={() => {
                  setExpanded(true);
                  setEditing(true);
                }}
              >
                Edit pay
              </Button>
              <MoreMenu
                label={`More actions for ${employee.name}`}
                items={[
                  { label: "Leave out of pay run", onSelect: () => void remove(), danger: true, disabled: busy },
                ]}
              />
            </>
          ) : null}
        </div>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {employee.problem ? <Notice tone="warning">{employee.problem}</Notice> : null}
      {employee.notes.map((note) => <Notice key={note}>{note}</Notice>)}

      {employee.pay && !editing ? (
        <div className={styles.payMetrics}>
          <div className={styles.payMetric}>
            <span className={styles.payMetricLabel}>Gross</span>
            <span className={styles.payMetricValue}>{formatMoney(employee.pay.gross)}</span>
          </div>
          <div className={styles.payMetric}>
            <span className={styles.payMetricLabel}>PAYE</span>
            <span className={styles.payMetricValue}>{formatMoney(employee.pay.paye)}</span>
          </div>
          <div className={styles.payMetric}>
            <span className={styles.payMetricLabel}>KiwiSaver (EE)</span>
            <span className={styles.payMetricValue}>{formatMoney(employee.pay.kiwiSaverEmployee)}</span>
          </div>
          <div className={styles.payMetric}>
            <span className={styles.payMetricLabel}>Net pay</span>
            <span className={`${styles.payMetricValue} ${styles.payMetricNet}`}>{formatMoney(employee.pay.netPay)}</span>
          </div>
          <div className={styles.payMetric}>
            <span className={styles.payMetricLabel}>Employer cost</span>
            <span className={styles.payMetricValue}>{formatMoney(employee.pay.employerCost)}</span>
          </div>
        </div>
      ) : null}

      {expanded || editing ? (
        <>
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
                  <Field label="Hours" hint="Leave blank to enter an amount.">
                    <input inputMode="decimal" placeholder="40" value={line.quantity} onChange={(event) => change(index, "quantity", event.target.value)} />
                  </Field>
                  {line.quantity.trim() ? (
                    <Field label="Rate" hint="Blank uses the hourly rate.">
                      <input inputMode="decimal" placeholder={employee.hourlyRate ?? "28.50"} value={line.rate} onChange={(event) => change(index, "rate", event.target.value)} />
                    </Field>
                  ) : (
                    <Field label="Amount">
                      <input inputMode="decimal" placeholder="0.00" value={line.amount} onChange={(event) => change(index, "amount", event.target.value)} />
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
          {employee.pay ? <PayRunFigures figures={employee.pay} /> : null}
        </>
      ) : null}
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
          <InfoPara>
            Also weigh the employment agreement, rosters, whether they work only when work is available, what you both reasonably expected, and whether they&apos;d have
            worked but for the holiday (s 12(3)). Employment NZ: you can&apos;t rely on one factor alone.
          </InfoPara>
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
          <input inputMode="decimal" placeholder="8" value={hoursWorked} onChange={(event) => setHoursWorked(event.target.value)} />
        </Field>
        <Field label="Penal rate" hint="Extra hourly rate, if any.">
          <input inputMode="decimal" placeholder="0.00" value={penal} onChange={(event) => setPenal(event.target.value)} />
        </Field>
        <Field label="Extra pay" hint="Bonus or allowance for the day, if any.">
          <input inputMode="decimal" placeholder="0.00" value={extra} onChange={(event) => setExtra(event.target.value)} />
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
