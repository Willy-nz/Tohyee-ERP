"use client";

import { Money } from "@/components/books";
import { useConfirm } from "@/components/confirm-dialog";
import { DateInput } from "@/components/date-input";
import { useApiData } from "@/components/hooks";
import { useModules } from "@/components/modules";
import { MoreMenu } from "@/components/more-menu";
import { datesAfterPayGroupChange, payPeriodEndFor, payRunTabs, type PayRunDateAnswers, type PayRunTabKey } from "@/components/payroll-form-rules";
import { PAY_FREQUENCY_LABELS } from "@/components/payroll-groups";
import { PayRunBankFileCard, PayRunPayslips } from "@/components/payroll-p5";
import { EmployeePay, PayRunFigures } from "@/components/payroll-pay-run-employee";
import { PayRunPaydayFilingCard } from "@/components/payroll-payday-filing";
import { PayRunWagePayments } from "@/components/payroll-payments";
import { Badge, Button, Card, Empty, Field, Notice, Stat, ui } from "@/components/ui";
import { api, errorMessage, newIdempotencyKey } from "@/lib/client/api";
import { addDays } from "@/lib/financial-year";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import type { PayGroup } from "@/lib/payroll/groups";
import type { PayItem } from "@/lib/payroll/pay-items";
import type { PayRun, PayRunPosting, PayRunStatus, PayRunSummary } from "@/lib/payroll/pay-runs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import styles from "./payroll-employees.module.css";

const STATUS: Record<PayRunStatus, { label: string; tone: "amber" | "green" | "neutral" }> = {
  draft: { label: "Draft", tone: "amber" },
  approved: { label: "Approved", tone: "green" },
  voided: { label: "Voided", tone: "neutral" },
};

function StatusBadge({ status }: { status: PayRunStatus }) {
  return <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>;
}

/** Payroll › Pay runs: list runs and start a new draft (PRUN1). */
export function PayRunList({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const groups = useApiData<{ payGroups: PayGroup[] }>("/api/payroll/groups", { organisationId });
  const runs = useApiData<{ payRuns: PayRunSummary[] }>("/api/payroll/pay-runs", { organisationId });
  const [showCreate, setShowCreate] = useState(false);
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
      const end = payPeriodEndFor(nextStart, group.payFrequency);
      suggestion = { periodStart: nextStart, payDate: end ?? nextStart };
    }
    // A group with no earlier pay run mustn't keep the dates suggested for the last group.
    const next = datesAfterPayGroupChange({ periodStart, payDate }, suggestedDates, suggestion);
    setPeriodStart(next.periodStart);
    setPayDate(next.payDate);
    setSuggestedDates(suggestion);
  };

  const computedEnd = selectedGroup && periodStart ? payPeriodEndFor(periodStart, selectedGroup.payFrequency) : null;
  const draftCount = allRuns.filter((run) => run.status === "draft").length;
  const approvedCount = allRuns.filter((run) => run.status === "approved").length;
  const voidedCount = allRuns.filter((run) => run.status === "voided").length;
  const visibleRuns = statusFilter === "all" ? allRuns : allRuns.filter((run) => run.status === statusFilter);
  const formVisible = showCreate || (!runs.loading && allRuns.length === 0);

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
          <div className={ui.actions}>
            <Button onClick={() => setShowCreate((open) => !open)}>
              {showCreate ? "Hide new pay run" : "Start pay run"}
            </Button>
            <MoreMenu
              label="More payroll actions"
              items={[
                { label: "Employees", href: "/operations/payroll/employees" },
                { label: "Pay groups", href: "/operations/payroll/groups" },
                { label: "IRD payments", href: "/operations/payroll/ird-payments" },
              ]}
            />
          </div>
        </div>
      ) : null}

      {formVisible ? (
        <Card title="Start a pay run">
          <form className={styles.stack} onSubmit={create}>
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
                      const end = payPeriodEndFor(next, selectedGroup.payFrequency);
                      if (end) setPayDate(end);
                    }
                  }}
                />
              </Field>
              <Field label="Pay date" hint="IRD's rates are picked by this date.">
                <DateInput required value={payDate} onChange={(event) => setPayDate(event.target.value)} />
              </Field>
            </div>
            {computedEnd && selectedGroup ? (
              <p className={styles.periodPreview}>
                Pay period: <strong>{formatDate(periodStart)}</strong> to <strong>{formatDate(computedEnd)}</strong> ({PAY_FREQUENCY_LABELS[selectedGroup.payFrequency].toLowerCase()})
              </p>
            ) : null}
            <div className={ui.actions}>
              <Button disabled={busy} type="submit">{busy ? "Creating draft…" : "Create draft pay run"}</Button>
              {allRuns.length > 0 ? (
                <Button disabled={busy} variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              ) : null}
            </div>
          </form>
        </Card>
      ) : null}

      {runs.error ? <Notice tone="error">{runs.error}</Notice> : null}
      {runs.loading ? (
        <Empty>Loading…</Empty>
      ) : visibleRuns.length ? (
        <Card>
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
        </Card>
      ) : (
        <Empty>{statusFilter === "all" ? "No pay runs yet." : `No ${statusFilter} pay runs.`}</Empty>
      )}
    </div>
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
  const [tab, setTab] = useState<PayRunTabKey>("people");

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
  // One step to a tab. A tab that goes away (the pay run is voided while on Payslips) falls back to People.
  const tabs = payRunTabs(run.status, accountingOn);
  const activeTab = tabs.some((entry) => entry.key === tab) ? tab : "people";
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
          <Stat label="PAYE" value={formatMoney(run.totals.paye)} />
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
              <MoreMenu
                label="More draft actions"
                items={[
                  {
                    label: "Update leave",
                    disabled: busy,
                    onSelect: () =>
                      void act(
                        () => api(`/api/payroll/pay-runs/${run.id}/leave`, { method: "POST", body: { organisationId } }),
                        "Leave worked out again from the bookings, public holidays and earlier pay runs.",
                      ),
                  },
                  { label: "Delete draft", danger: true, disabled: busy, onSelect: () => void remove() },
                ]}
              />
            </div>
          </>
        ) : null}
        {run.status === "approved" ? (
          <details className={styles.dangerDisclosure}>
            <summary>Void this pay run…</summary>
            <form className={styles.disclosureBody} onSubmit={voidRun}>
              <div className={ui.grid2}>
                <Field label="Void date" hint="Can't be before the pay date or in a locked period. Void wage and IRD payments first.">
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

      <div className={ui.tabs} role="tablist" aria-label="Pay run">
        {tabs.map((entry) => (
          <button
            key={entry.key}
            type="button"
            role="tab"
            aria-selected={activeTab === entry.key}
            className={`${ui.tab} ${activeTab === entry.key ? ui.tabActive : ""}`}
            onClick={() => setTab(entry.key)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {activeTab === "filing" ? <PayRunPaydayFilingCard key={`${run.id}:payday-filing`} organisationId={organisationId} payRunId={run.id} /> : null}

      {activeTab === "pay" && run.status === "approved" ? (
        <PayRunBankFileCard key={`${run.id}:bank-file`} organisationId={organisationId} payRunId={run.id} payDate={run.payDate} />
      ) : null}
      {activeTab === "pay" && accountingOn ? <PayRunWagePayments key={`${run.id}:${run.status}`} organisationId={organisationId} payRunId={run.id} /> : null}

      {activeTab === "payslips" ? <PayRunPayslips key={`${run.id}:payslips`} organisationId={organisationId} payRunId={run.id} /> : null}

      {activeTab === "totals" ? (
        <Card title="Totals">
          <PayRunFigures figures={run.totals} />
        </Card>
      ) : null}

      {activeTab === "people" ? (
      <div className={styles.stack}>
        {run.employees.length > 3 ? (
          <div className={styles.toolbar}>
            <input
              aria-label="Filter employees in this pay run"
              className={styles.searchInput}
              placeholder={`Filter ${run.employees.length} employees by name or tax code`}
              type="search"
              value={employeeSearch}
              onChange={(event) => setEmployeeSearch(event.target.value)}
            />
          </div>
        ) : null}
        {visibleEmployees.map((employee) => (
          <EmployeePay
            key={`${employee.employeeId}:${JSON.stringify(employee.lines)}`}
            defaultExpanded={false}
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
      ) : null}

      {activeTab === "totals" && run.status !== "draft" ? (
          <Card
            title="Cost allocation"
            description={
              run.inBooks
                ? "How each person's earnings and employer KiwiSaver were split by their allocation on the pay date. Only people with payroll access see this."
                : "How each person's earnings and employer KiwiSaver were split by their allocation on the pay date, for payroll's reports."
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
      ) : null}
    </div>
  );
}
