"use client";

import { PayrollEmployeeImport } from "@/components/payroll-employee-import";
import { EmploymentSigning } from "@/components/signing/staff-signing";
import { DateInput } from "@/components/date-input";
import { useConfirm } from "@/components/confirm-dialog";
import { type FormEvent, useRef, useState } from "react";
import { useApiData } from "@/components/hooks";
import { describePay, EmployeeAllocation, EmployeePayRates } from "@/components/payroll-employee-pay";
import { kiwiSaverRatesOnStatusChange, sameAnswers } from "@/components/payroll-form-rules";
import { EmployeeLeave } from "@/components/payroll-leave";
import { Badge, Button, Card, Empty, Field, Notice, Stat, ui } from "@/components/ui";
import { api, errorMessage, newIdempotencyKey } from "@/lib/client/api";
import { cmp, dec } from "@/lib/money/decimal";
import { TAX_CODES } from "@/lib/payroll/calculations";
import type { Employee, EmployeeSummary } from "@/lib/payroll/employees";
import type { EmployeeGroup, PayGroup } from "@/lib/payroll/groups";
import { isValidIrdCheckDigit } from "@/lib/payroll/payday-filing";
import { PAYROLL_RATE_EDITIONS } from "@/lib/payroll/rates";
import styles from "./payroll-employees.module.css";

/** Shown beside the employee, not saved from the form. */
type ReadOnly = "reportsToName" | "payGroupName" | "employeeGroupName" | "primaryDepartment";

type Draft = Omit<Employee, "id" | "isArchived" | "kiwiSaverStatus" | "payFrequency" | "payBasis" | "studentLoan" | ReadOnly> & {
  kiwiSaverStatus: Employee["kiwiSaverStatus"] | "";
  payFrequency: Employee["payFrequency"] | "";
  payBasis: Employee["payBasis"] | "";
  studentLoan: boolean | null;
};

const EMPTY_DRAFT: Draft = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  postalAddress: "",
  dateOfBirth: "",
  taxCode: "",
  irdNumber: "",
  kiwiSaverStatus: "",
  kiwiSaverEmployeeRate: "",
  kiwiSaverEmployerRate: "",
  esctRate: null,
  kiwiSaverReductionFrom: "",
  kiwiSaverReductionTo: "",
  studentLoan: null,
  payFrequency: "",
  payBasis: "",
  annualSalary: "",
  hourlyRate: null,
  ordinaryHoursPerWeek: null,
  startDate: "",
  finishDate: "",
  bankAccount: "",
  jobTitle: "",
  reportsToId: null,
  payGroupId: null,
  employeeGroupId: null,
};

/** IRD's ESCT rates (spec 5.21), from the rates Tohyee has. */
const ESCT_RATES = [
  ...new Set(PAYROLL_RATE_EDITIONS.flatMap((edition) => edition.esct.flatMap((dated) => dated.value.map((band) => band.rate)))),
].sort((a, b) => cmp(dec(a), dec(b)));

const FLAT_TAX_CODES = new Set(["ND", "NSW", "CAE", "EDW"]);

const STATUS_LABELS: Record<Employee["kiwiSaverStatus"], string> = {
  enrolled: "Enrolled",
  not_enrolled: "Not enrolled",
  opted_out: "Opted out",
  savings_suspension: "Savings suspension",
  not_eligible: "Not eligible",
};

const FREQUENCY_LABELS: Record<Employee["payFrequency"], string> = {
  weekly: "Weekly",
  fortnightly: "Fortnightly",
  four_weekly: "Every four weeks",
  monthly: "Monthly",
};

function draftFrom(employee: Employee): Draft {
  const draft = { ...employee } as Partial<Employee>;
  delete draft.id;
  delete draft.isArchived;
  delete draft.reportsToName;
  delete draft.payGroupName;
  delete draft.employeeGroupName;
  delete draft.primaryDepartment;
  return draft as Draft;
}

/** A new employee's pay is their starting pay; after that pay changes under Pay rates (PE7). */
function fieldsFrom(draft: Draft, isNew: boolean) {
  const job = {
    jobTitle: draft.jobTitle || null,
    reportsToId: draft.reportsToId || null,
    payGroupId: draft.payGroupId || null,
    employeeGroupId: draft.employeeGroupId || null,
  };
  const enrolled = draft.kiwiSaverStatus === "enrolled";
  const kiwiSaverRates = {
    kiwiSaverEmployeeRate: enrolled ? draft.kiwiSaverEmployeeRate : draft.kiwiSaverEmployeeRate || "0",
    kiwiSaverEmployerRate: enrolled ? draft.kiwiSaverEmployerRate : draft.kiwiSaverEmployerRate || "0",
  };
  if (!isNew) {
    const rest: Partial<Draft> = { ...draft };
    delete rest.payBasis;
    delete rest.annualSalary;
    delete rest.hourlyRate;
    delete rest.ordinaryHoursPerWeek;
    return {
      ...rest,
      ...job,
      ...kiwiSaverRates,
      esctRate: draft.esctRate || null,
      kiwiSaverReductionFrom: draft.kiwiSaverReductionFrom || null,
      kiwiSaverReductionTo: draft.kiwiSaverReductionTo || null,
      email: draft.email || null,
      phone: draft.phone || null,
      postalAddress: draft.postalAddress || null,
      dateOfBirth: draft.dateOfBirth || null,
      finishDate: draft.finishDate || null,
    };
  }
  return {
    ...draft,
    ...job,
    ...kiwiSaverRates,
    esctRate: draft.esctRate || null,
    kiwiSaverReductionFrom: draft.kiwiSaverReductionFrom || null,
    kiwiSaverReductionTo: draft.kiwiSaverReductionTo || null,
    email: draft.email || null,
    phone: draft.phone || null,
    postalAddress: draft.postalAddress || null,
    dateOfBirth: draft.dateOfBirth || null,
    finishDate: draft.finishDate || null,
    annualSalary: draft.payBasis === "salary" ? draft.annualSalary : null,
    hourlyRate: draft.payBasis === "hourly" ? draft.hourlyRate : null,
    ordinaryHoursPerWeek: draft.payBasis === "hourly" ? draft.ordinaryHoursPerWeek : null,
  };
}

export function PayrollEmployees({ organisationId }: { organisationId: string }) {
  const confirm = useConfirm();
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const { data, error, loading, reload } = useApiData<{ employees: EmployeeSummary[] }>("/api/payroll/employees", {
    organisationId,
    includeArchived,
  });
  const groups = useApiData<{ payGroups: PayGroup[]; employeeGroups: EmployeeGroup[] }>("/api/payroll/groups", {
    organisationId,
    includeArchived: true,
  });
  const [current, setCurrent] = useState<Employee | null>(null);

  const change = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const handleTaxCodeChange = (raw: string) => {
    const normalized = raw.trim().replace(/\s+/g, " ").toUpperCase();
    setDraft((prev) => {
      const next: Draft = { ...prev, taxCode: raw };
      if ((TAX_CODES as readonly string[]).includes(normalized) && !FLAT_TAX_CODES.has(normalized)) {
        next.studentLoan = normalized.endsWith(" SL");
      }
      return next;
    });
  };

  const handleKiwiSaverStatusChange = (status: Draft["kiwiSaverStatus"]) => {
    setDraft((prev) => {
      const rates = kiwiSaverRatesOnStatusChange({ employee: prev.kiwiSaverEmployeeRate, employer: prev.kiwiSaverEmployerRate }, status);
      return { ...prev, kiwiSaverStatus: status, kiwiSaverEmployeeRate: rates.employee, kiwiSaverEmployerRate: rates.employer };
    });
  };

  /** Asks before throwing away answers that haven't been saved. True when it's fine to carry on. */
  const okToLeaveEditor = async () => {
    if (!editorOpen) return true;
    const saved = selectedId && current ? draftFrom(current) : EMPTY_DRAFT;
    if (sameAnswers(draft, saved)) return true;
    const who = selectedId && current ? `${current.firstName} ${current.lastName}` : "this new employee";
    return confirm(`Discard the changes to ${who} that haven't been saved?`, { confirmLabel: "Discard changes", cancelLabel: "Keep editing" });
  };

  const scrollToEditor = () => {
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };

  const startNew = async () => {
    if (!(await okToLeaveEditor())) return;
    setSelectedId(null);
    setCurrent(null);
    setDraft(EMPTY_DRAFT);
    setEditorOpen(true);
    setMessage(null);
    scrollToEditor();
  };

  const resetEditor = () => {
    setEditorOpen(false);
    setSelectedId(null);
    setCurrent(null);
    setDraft(EMPTY_DRAFT);
  };

  const closeEditor = async () => {
    if (await okToLeaveEditor()) resetEditor();
  };

  const editAnother = async (id: string) => {
    if (id !== selectedId && !(await okToLeaveEditor())) return;
    await edit(id);
  };

  const edit = async (id: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await api<{ employee: Employee }>(`/api/payroll/employees/${id}`, {
        query: { organisationId },
      });
      setSelectedId(id);
      setCurrent(response.employee);
      setDraft(draftFrom(response.employee));
      setEditorOpen(true);
      scrollToEditor();
    } catch (cause) {
      setMessage({ tone: "error", text: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const fields = fieldsFrom(draft, !selectedId);
      const response = selectedId
        ? await api<{ employee: Employee }>(`/api/payroll/employees/${selectedId}`, {
            method: "PATCH",
            body: { organisationId, ...fields },
          })
        : await api<{ employee: Employee; created: boolean }>("/api/payroll/employees", {
            method: "POST",
            body: { organisationId, idempotencyKey: newIdempotencyKey("employee"), ...fields },
          });
      setSelectedId(response.employee.id);
      setCurrent(response.employee);
      setDraft(draftFrom(response.employee));
      setMessage({ tone: "success", text: `${response.employee.firstName} ${response.employee.lastName} saved.` });
      reload();
    } catch (cause) {
      setMessage({ tone: "error", text: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  };

  const archive = async (employee: EmployeeSummary) => {
    const label = `${employee.firstName} ${employee.lastName}`;
    const question = employee.isArchived
      ? `Restore ${label} to active employees?`
      : `Archive ${label}? They won't appear on new pay runs, and their past pay history stays intact.`;
    if (!(await confirm(question))) return;
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/payroll/employees/${employee.id}`, {
        method: "PATCH",
        body: { organisationId, isArchived: !employee.isArchived },
      });
      if (selectedId === employee.id) resetEditor();
      setMessage({ tone: "success", text: employee.isArchived ? `${label} restored.` : `${label} archived.` });
      reload();
    } catch (cause) {
      setMessage({ tone: "error", text: errorMessage(cause) });
    } finally {
      setBusy(false);
    }
  };

  const allEmployees = data?.employees ?? [];
  const activeEmployees = allEmployees.filter((employee) => !employee.isArchived);
  const salariedCount = activeEmployees.filter((employee) => employee.payBasis === "salary").length;
  const hourlyCount = activeEmployees.filter((employee) => employee.payBasis === "hourly").length;
  const missingBankCount = activeEmployees.filter((employee) => !employee.hasBankAccount).length;
  const query = search.trim().toLowerCase();
  const visibleEmployees = query
    ? allEmployees.filter((employee) =>
        [
          `${employee.firstName} ${employee.lastName}`,
          employee.jobTitle,
          employee.primaryDepartment?.name,
          employee.payGroupName,
          employee.employeeGroupName,
        ]
          .filter(Boolean)
          .some((field) => field!.toLowerCase().includes(query)),
      )
    : allEmployees;

  const irdDigits = draft.irdNumber.replace(/[\s-]/g, "");
  const irdCheckWarning =
    irdDigits.length >= 8 && irdDigits.length <= 9 && /^\d+$/.test(irdDigits) && !isValidIrdCheckDigit(irdDigits);
  const kiwiSaverEnrolled = draft.kiwiSaverStatus === "enrolled";
  const hasReductionDates = Boolean(draft.kiwiSaverReductionFrom || draft.kiwiSaverReductionTo);

  return (
    <div className={styles.stack}>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <Card
        title="Employees"
        actions={
          <div className={ui.actions}>
            <Button size="small" variant="secondary" onClick={() => setShowImport((open) => !open)}>
              {showImport ? "Hide import" : "Import CSV / Excel"}
            </Button>
            <Button size="small" onClick={() => void startNew()}>+ Add employee</Button>
          </div>
        }
      >
        <div className={styles.stack}>
          {activeEmployees.length > 0 ? (
            <div className={ui.statRow}>
              <Stat label="Active employees" value={activeEmployees.length} />
              <Stat label="Salaried" value={salariedCount} />
              <Stat label="Hourly" value={hourlyCount} />
              <Stat label="Missing bank account" value={missingBankCount} />
            </div>
          ) : null}

          <div className={styles.toolbar}>
            <div className={styles.toolbarLeft}>
              <input
                aria-label="Search employees"
                className={styles.searchInput}
                placeholder="Search by name, role, department or pay group…"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <label className={ui.checkbox}>
              <input checked={includeArchived} type="checkbox" onChange={(event) => setIncludeArchived(event.target.checked)} />
              Include archived
            </label>
          </div>

          {loading ? (
            <Empty>Loading employees…</Empty>
          ) : visibleEmployees.length ? (
            <div className={ui.tableWrap}>
              <table className={ui.stackOnPhone}>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Pay</th>
                    <th>IRD &amp; bank</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEmployees.map((employee) => (
                    <tr key={employee.id}>
                      <td data-label="Employee">
                        <strong>{employee.firstName} {employee.lastName}</strong>
                        <br />
                        <small>{[employee.jobTitle, employee.reportsToName ? `reports to ${employee.reportsToName}` : null, `starts ${employee.startDate}`].filter(Boolean).join(" · ")}</small>
                      </td>
                      <td data-label="Department">
                        {employee.primaryDepartment?.name ?? "—"}
                        {employee.employeeGroupName ? <><br /><small>{employee.employeeGroupName}</small></> : null}
                      </td>
                      <td data-label="Pay">
                        {employee.payBasis === "salary" ? `$${employee.annualSalary} / yr` : `$${employee.hourlyRate} / hr`}
                        <br />
                        <small>{FREQUENCY_LABELS[employee.payFrequency]}{employee.payGroupName ? ` · ${employee.payGroupName}` : ""}</small>
                      </td>
                      <td data-label="IRD & bank">
                        {employee.hasIrdNumber ? <Badge tone="green">IRD saved</Badge> : <Badge tone="amber">No IRD</Badge>}{" "}
                        {employee.hasBankAccount ? <Badge tone="green">Bank saved</Badge> : <Badge tone="neutral">No bank</Badge>}
                      </td>
                      <td data-label="Status">
                        {employee.isArchived ? <Badge tone="neutral">Archived</Badge> : <Badge tone="green">Active</Badge>}
                      </td>
                      <td data-label="Actions">
                        <div className={ui.actions}>
                          <Button disabled={busy} size="small" variant="secondary" onClick={() => void editAnother(employee.id)}>Edit</Button>
                          <Button disabled={busy} size="small" variant="secondary" onClick={() => void archive(employee)}>
                            {employee.isArchived ? "Restore" : "Archive"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>
              {query
                ? `No employees match "${search.trim()}".`
                : includeArchived
                  ? "No employees found."
                  : "No active employees yet. Click + Add employee or Import CSV / Excel to get started."}
            </Empty>
          )}
        </div>
      </Card>

      {showImport ? (
        <PayrollEmployeeImport
          organisationId={organisationId}
          onImported={reload}
        />
      ) : null}

      {editorOpen ? (
        <div className={styles.stack} ref={editorRef}>
          <Card
            title={selectedId && current ? `Edit ${current.firstName} ${current.lastName}` : "Add an employee"}
            actions={
              <Button disabled={busy} size="small" variant="secondary" onClick={() => void closeEditor()}>
                Close
              </Button>
            }
          >
            <form className={styles.stack} onSubmit={save}>
              <div className={styles.formSection}>
                <h3 className={styles.formSectionTitle}>Personal details</h3>
                <div className={ui.grid2}>
                  <Field label="First name">
                    <input autoComplete="given-name" maxLength={100} required value={draft.firstName} onChange={(event) => change("firstName", event.target.value)} />
                  </Field>
                  <Field label="Last name">
                    <input autoComplete="family-name" maxLength={100} required value={draft.lastName} onChange={(event) => change("lastName", event.target.value)} />
                  </Field>
                  <Field label="Email">
                    <input autoComplete="email" maxLength={320} type="email" value={draft.email ?? ""} onChange={(event) => change("email", event.target.value)} />
                  </Field>
                  <Field label="Phone">
                    <input autoComplete="tel" maxLength={50} value={draft.phone ?? ""} onChange={(event) => change("phone", event.target.value)} />
                  </Field>
                  <Field label="Date of birth" hint="Used for KiwiSaver compulsory employer contribution age rules (16–64).">
                    <DateInput autoComplete="bday" value={draft.dateOfBirth ?? ""} onChange={(event) => change("dateOfBirth", event.target.value)} />
                  </Field>
                  <Field label="Postal address">
                    <textarea autoComplete="street-address" maxLength={1000} value={draft.postalAddress ?? ""} onChange={(event) => change("postalAddress", event.target.value)} />
                  </Field>
                </div>
              </div>

              <div className={styles.formSection}>
                <h3 className={styles.formSectionTitle}>Tax &amp; KiwiSaver</h3>
                <div className={ui.grid2}>
                  <Field
                    label="IRD number"
                    hint={
                      irdCheckWarning ? (
                        <span className={styles.warnHint}>This number fails IRD&apos;s check-digit test — double-check for typos.</span>
                      ) : (
                        "Encrypted when saved. Only people with payroll access can see it."
                      )
                    }
                  >
                    <input autoComplete="off" inputMode="numeric" placeholder="e.g. 123-456-789" required value={draft.irdNumber} onChange={(event) => change("irdNumber", event.target.value)} />
                  </Field>
                  <Field label="Tax code" hint="Pick a standard NZ tax code (e.g. M, ME, M SL, S, SH).">
                    <input
                      autoComplete="off"
                      list="nz-tax-codes"
                      maxLength={20}
                      placeholder="e.g. M"
                      required
                      value={draft.taxCode}
                      onChange={(event) => handleTaxCodeChange(event.target.value)}
                    />
                  </Field>
                  <datalist id="nz-tax-codes">
                    {TAX_CODES.map((code) => (
                      <option key={code} value={code} />
                    ))}
                  </datalist>
                  <Field label="Student loan" hint="Automatically matched when you choose a tax code with or without SL.">
                    <select
                      required
                      value={draft.studentLoan === null ? "" : String(draft.studentLoan)}
                      onChange={(event) => change("studentLoan", event.target.value === "" ? null : event.target.value === "true")}
                    >
                      <option value="">Choose</option>
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  </Field>
                  <Field label="KiwiSaver status">
                    <select required value={draft.kiwiSaverStatus} onChange={(event) => handleKiwiSaverStatusChange(event.target.value as Draft["kiwiSaverStatus"])}>
                      <option value="">Choose a status</option>
                      {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </Field>
                  {kiwiSaverEnrolled ? (
                    <>
                      <Field label="KiwiSaver employee rate (%)" hint="Enter the employee's current rate (e.g. 3.5, 4, 6, 8 or 10).">
                        <input inputMode="decimal" required value={draft.kiwiSaverEmployeeRate} onChange={(event) => change("kiwiSaverEmployeeRate", event.target.value)} />
                      </Field>
                      <Field label="KiwiSaver employer rate (%)" hint="Enter the employer's current rate (minimum 3.5% from 1 Apr 2026).">
                        <input inputMode="decimal" required value={draft.kiwiSaverEmployerRate} onChange={(event) => change("kiwiSaverEmployerRate", event.target.value)} />
                      </Field>
                      <Field label="ESCT rate (%)" hint="Based on last year's pay plus employer contributions (IRD ESCT bands).">
                        <select value={draft.esctRate ?? ""} onChange={(event) => change("esctRate", event.target.value || null)}>
                          <option value="">Not set</option>
                          {ESCT_RATES.map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
                        </select>
                      </Field>
                    </>
                  ) : null}
                </div>
                {kiwiSaverEnrolled ? (
                  <details className={styles.disclosure} open={hasReductionDates}>
                    <summary>Temporary KiwiSaver rate reduction (optional — only if approved by IRD)</summary>
                    <div className={styles.disclosureBody}>
                      <div className={ui.grid2}>
                        <Field label="Temporary rate reduction from">
                          <DateInput value={draft.kiwiSaverReductionFrom ?? ""} onChange={(event) => change("kiwiSaverReductionFrom", event.target.value)} />
                        </Field>
                        <Field label="Temporary rate reduction to">
                          <DateInput value={draft.kiwiSaverReductionTo ?? ""} onChange={(event) => change("kiwiSaverReductionTo", event.target.value)} />
                        </Field>
                      </div>
                    </div>
                  </details>
                ) : null}
              </div>

              <div className={styles.formSection}>
                <h3 className={styles.formSectionTitle}>Pay &amp; employment</h3>
                <div className={ui.grid2}>
                  <Field label="Pay frequency">
                    <select required value={draft.payFrequency} onChange={(event) => change("payFrequency", event.target.value as Draft["payFrequency"])}>
                      <option value="">Choose a frequency</option>
                      {Object.entries(FREQUENCY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </Field>
                  <Field label="Pay group" hint="Everyone in a pay group is paid together on its frequency.">
                    <select value={draft.payGroupId ?? ""} onChange={(event) => change("payGroupId", event.target.value || null)}>
                      <option value="">None</option>
                      {(groups.data?.payGroups ?? [])
                        .filter((group) => !group.isArchived || group.id === draft.payGroupId)
                        .map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                    </select>
                  </Field>
                  {selectedId ? (
                    <Field label="Current pay" hint="Change pay under Pay rates below, with the date the new rate starts.">
                      <input readOnly value={current ? describePay(current) : ""} />
                    </Field>
                  ) : (
                    <>
                      <Field label="Ordinary pay">
                        <select required value={draft.payBasis} onChange={(event) => change("payBasis", event.target.value as Draft["payBasis"])}>
                          <option value="">Choose a pay type</option>
                          <option value="salary">Salary</option>
                          <option value="hourly">Hourly</option>
                        </select>
                      </Field>
                      {draft.payBasis === "salary" ? (
                        <Field label="Annual salary (NZD)">
                          <input inputMode="decimal" required value={draft.annualSalary ?? ""} onChange={(event) => change("annualSalary", event.target.value)} />
                        </Field>
                      ) : draft.payBasis === "hourly" ? (
                        <>
                          <Field label="Hourly rate (NZD)">
                            <input inputMode="decimal" required value={draft.hourlyRate ?? ""} onChange={(event) => change("hourlyRate", event.target.value)} />
                          </Field>
                          <Field label="Ordinary hours per week">
                            <input inputMode="decimal" required value={draft.ordinaryHoursPerWeek ?? ""} onChange={(event) => change("ordinaryHoursPerWeek", event.target.value)} />
                          </Field>
                        </>
                      ) : null}
                    </>
                  )}
                  <Field label="Start date">
                    <DateInput required value={draft.startDate} onChange={(event) => change("startDate", event.target.value)} />
                  </Field>
                  <Field label="Finish date">
                    <DateInput value={draft.finishDate ?? ""} onChange={(event) => change("finishDate", event.target.value)} />
                  </Field>
                  <Field label="Bank account" hint="Encrypted when saved. Leave blank if not yet supplied.">
                    <input autoComplete="off" placeholder="00-0000-0000000-00" value={draft.bankAccount ?? ""} onChange={(event) => change("bankAccount", event.target.value)} />
                  </Field>
                </div>
              </div>

              <div className={styles.formSection}>
                <h3 className={styles.formSectionTitle}>Role &amp; reporting</h3>
                <div className={ui.grid2}>
                  <Field label="Job title">
                    <input maxLength={100} value={draft.jobTitle ?? ""} onChange={(event) => change("jobTitle", event.target.value)} />
                  </Field>
                  <Field label="Reports to">
                    <select value={draft.reportsToId ?? ""} onChange={(event) => change("reportsToId", event.target.value || null)}>
                      <option value="">No one</option>
                      {allEmployees
                        .filter((employee) => employee.id !== selectedId && (!employee.isArchived || employee.id === draft.reportsToId))
                        .map((employee) => <option key={employee.id} value={employee.id}>{employee.firstName} {employee.lastName}</option>)}
                      {draft.reportsToId && current?.reportsToId === draft.reportsToId && !allEmployees.some((employee) => employee.id === draft.reportsToId) ? (
                        <option value={draft.reportsToId}>{current.reportsToName}</option>
                      ) : null}
                    </select>
                  </Field>
                  <Field label="Employee group" hint="For reporting.">
                    <select value={draft.employeeGroupId ?? ""} onChange={(event) => change("employeeGroupId", event.target.value || null)}>
                      <option value="">None</option>
                      {(groups.data?.employeeGroups ?? [])
                        .filter((group) => !group.isArchived || group.id === draft.employeeGroupId)
                        .map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                    </select>
                  </Field>
                </div>
              </div>

              <div className={ui.actions}>
                <Button disabled={busy} type="submit">{busy ? "Saving…" : "Save employee"}</Button>
                <Button disabled={busy} variant="secondary" onClick={() => void closeEditor()}>Cancel</Button>
                {selectedId ? <Button disabled={busy} variant="secondary" onClick={() => void startNew()}>+ Add another</Button> : null}
              </div>
            </form>
          </Card>

          {selectedId && current ? <EmploymentSigning key={current.id} organisationId={organisationId} employee={current} /> : null}

          {selectedId ? (
            <>
              <EmployeePayRates
                key={`rates-${selectedId}`}
                organisationId={organisationId}
                employeeId={selectedId}
                onSaved={() => {
                  reload();
                  void edit(selectedId);
                }}
              />
              <EmployeeAllocation key={`allocation-${selectedId}`} organisationId={organisationId} employeeId={selectedId} onSaved={reload} />
              <EmployeeLeave key={`leave-${selectedId}`} organisationId={organisationId} employeeId={selectedId} />
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
