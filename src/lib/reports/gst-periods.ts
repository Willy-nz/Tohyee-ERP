import type { OrgTx } from "@/lib/db/org-transaction";
import { type GstPeriodSetting, gstPeriodSetting } from "@/lib/reports/gst-boxes";
import type { GstBasis } from "@/lib/tax/categories";

/** The organisation's GST basis; locking it also makes filings and answers take turns. */
export async function gstBasis(tx: OrgTx, options: { lock: boolean }): Promise<GstBasis> {
  const result = await tx.query<{ gst_basis: GstBasis }>(
    `select gst_basis from organisation_settings where id = true${options.lock ? " for update" : ""}`,
  );
  return result.rows[0].gst_basis;
}

/** The organisation's GST period setting (GP1), or null when it isn't set. */
export async function loadGstPeriodSetting(tx: OrgTx): Promise<GstPeriodSetting | null> {
  const found = await tx.query<{ months: number | null; end_month: number | null }>(
    "select gst_period_months as months, gst_period_end_month as end_month from organisation_settings where id = true",
  );
  const row = found.rows[0];
  return row && row.months !== null && row.end_month !== null ? gstPeriodSetting(row.months, row.end_month) : null;
}

/** The filed return with the latest period, or null. */
export async function latestFiledGstPeriod(tx: OrgTx): Promise<{ periodStart: string; periodEnd: string } | null> {
  const found = await tx.query<{ period_start: string; period_end: string }>(
    "select period_start::text, period_end::text from gst_returns order by period_end desc limit 1",
  );
  const row = found.rows[0];
  return row ? { periodStart: row.period_start, periodEnd: row.period_end } : null;
}
