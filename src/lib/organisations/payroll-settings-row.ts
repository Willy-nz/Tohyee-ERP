import type { OrgTx } from "@/lib/db/org-transaction";
import type { IrdPaymentFrequency } from "@/lib/payroll/ird-due-dates";

/** The organisation's payroll settings as stored, for payroll and for the books (income tax's leave add-back). */
type SettingsRow = {
  payroll_approver_must_differ: boolean;
  payroll_ird_payment_frequency: IrdPaymentFrequency;
  payroll_leave_expense_account_id: string | null;
  payroll_leave_liability_account_id: string | null;
  leave_expense_code: string | null;
  leave_liability_code: string | null;
  payroll_timesheet_first_day: number;
  payroll_standard_week: string;
};

export async function settingsRow(tx: OrgTx): Promise<SettingsRow | undefined> {
  const result = await tx.query<SettingsRow>(
    `select s.payroll_approver_must_differ, s.payroll_ird_payment_frequency,
            s.payroll_leave_expense_account_id::text, s.payroll_leave_liability_account_id::text,
            e.code as leave_expense_code, l.code as leave_liability_code,
            s.payroll_timesheet_first_day, s.payroll_standard_week::text
       from organisation_settings s
       left join accounts e on e.id = s.payroll_leave_expense_account_id
       left join accounts l on l.id = s.payroll_leave_liability_account_id
      where s.id = true`,
  );
  return result.rows[0];
}

/** The leave liability accounts' ids, or null where not set. */
export async function leaveLiabilityAccountIds(tx: OrgTx): Promise<{ expenseAccountId: string | null; liabilityAccountId: string | null }> {
  const row = await settingsRow(tx);
  return { expenseAccountId: row?.payroll_leave_expense_account_id ?? null, liabilityAccountId: row?.payroll_leave_liability_account_id ?? null };
}
