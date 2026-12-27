import type { Migration } from "@/lib/db/migrations/types";

/**
 * Where an employee's earnings on a draft pay run came from (LTF1-LTF3):
 * Tohyee's untouched starting hours or salary, worked out from the usual
 * week or timesheets, or saved by a person, and when. A pay that can't be
 * worked out around unpaid leave, holidays or hours that vary waits for a
 * person to save it. Null on pay runs made before this.
 */
export const migration: Migration = {
  version: "0348",
  name: "pay-run-earnings-entry",
  sql: `
alter table payroll_pay_run_employees
  add column earnings_entry text check (earnings_entry in ('default', 'worked_out', 'by_hand')),
  add column earnings_entered_at timestamptz,
  add column earnings_entered_by_email text,
  add constraint payroll_pay_run_employees_by_hand_check
    check (earnings_entry is distinct from 'by_hand' or (earnings_entered_at is not null and earnings_entered_by_email is not null));
`,
};
