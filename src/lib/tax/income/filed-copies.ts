import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import type { IncomeTaxReport } from "@/lib/tax/income/service";

/*
 * The copy of an income year's figures kept when its return is marked filed
 * (ITX76): what the workpaper, account treatments, assets and return boxes
 * were then. The Income tax page keeps working the year out from today's
 * books and settings beside it. Append-only.
 */

type Supported = Extract<IncomeTaxReport, { supported: true }>;
export type FiledFigures = Pick<Supported, "label" | "start" | "end" | "accounts" | "workpaper" | "typed" | "adjustments" | "paidTotal" | "ir3" | "ir4" | "ir6" | "ir10" | "ica"> & {
  taxpayerType: Supported["settings"]["taxpayerType"];
  /** Assets with tax figures for the year. */
  taxAssets: Supported["taxAssets"];
  /** Left out of copies kept before these existed. */
  dividends?: Supported["dividends"];
  rental?: Supported["rental"];
  rentalProperties?: Supported["rentalProperties"];
};
export type FiledCopy = { id: string; returnFiledOn: string; assessedRit: string; figures: FiledFigures; createdByEmail: string | null; createdAt: string };

type Row = { id: string; return_filed_on: string; assessed_rit: string; figures: FiledFigures; created_by_email: string | null; created_at: string };

/** An income year's filed copies, newest first. */
export async function listFiledCopies(tx: OrgTx, incomeYear: number): Promise<FiledCopy[]> {
  const result = await tx.query<Row>(
    `select id::text, return_filed_on::text, assessed_rit::text, figures, created_by_email, created_at
       from income_tax_filed_copies c where income_year = $1 order by c.id desc`,
    [incomeYear],
  );
  return result.rows.map((row) => ({
    id: row.id,
    returnFiledOn: row.return_filed_on,
    assessedRit: row.assessed_rit,
    figures: row.figures,
    createdByEmail: row.created_by_email,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

/** Keeps a copy of the year as `report` has it. */
export async function keepFiledCopy(tx: OrgTx, input: { returnFiledOn: string; assessedRit: string; report: Supported }): Promise<void> {
  const { report } = input;
  const figures: FiledFigures = {
    taxpayerType: report.settings.taxpayerType,
    label: report.label,
    start: report.start,
    end: report.end,
    accounts: report.accounts,
    workpaper: report.workpaper,
    typed: report.typed,
    adjustments: report.adjustments,
    taxAssets: report.taxAssets.filter((asset) => asset.year !== null),
    paidTotal: report.paidTotal,
    dividends: report.dividends,
    rental: report.rental,
    rentalProperties: report.rentalProperties,
    ir3: report.ir3,
    ir4: report.ir4,
    ir6: report.ir6,
    ir10: report.ir10,
    ica: report.ica,
  };
  const inserted = await tx.query<{ id: string }>(
    `insert into income_tax_filed_copies (income_year, return_filed_on, assessed_rit, figures, created_by_email)
     values ($1, $2::date, $3::numeric, $4::jsonb, $5) returning id::text`,
    [report.incomeYear, input.returnFiledOn, input.assessedRit, JSON.stringify(figures), tx.actor.email],
  );
  await writeAuditEvent(tx, {
    eventType: "income_tax.filed_copy_kept",
    entityType: "income_tax_filed_copy",
    entityId: inserted.rows[0].id,
    details: { incomeYear: report.incomeYear, returnFiledOn: input.returnFiledOn, assessedRit: input.assessedRit, taxableIncome: report.workpaper.taxableIncome, rit: report.workpaper.rit },
  });
}
