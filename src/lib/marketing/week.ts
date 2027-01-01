import { writeAuditEvent } from "@/lib/audit";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { type Balance, type BalancePost, weekBalance } from "@/lib/marketing/balance";
import { shiftDays, weekOf } from "@/lib/marketing/plan";
import { requireMarketing } from "@/lib/organisations/marketing-switch";

/** How many posts a week the organisation is after (MKT37). Null until it says. */
export async function getPostsAWeek(tx: OrgTx): Promise<number | null> {
  await requireMarketing(tx);
  return (await tx.query<{ target: number | null }>("select posts_a_week as target from marketing_settings where id = true")).rows[0]?.target ?? null;
}

export async function setPostsAWeek(tx: OrgTx, input: unknown): Promise<number | null> {
  const was = await getPostsAWeek(tx);
  const target = input === null || input === "" ? null : Number(input);
  if (target !== null && !(Number.isInteger(target) && target >= 1 && target <= 50)) throw new ValidationError("Posts a week must be a whole number from 1 to 50, or empty.");
  if (target !== was) {
    await tx.query("update marketing_settings set posts_a_week = $1, updated_by_email = $2, updated_at = now() where id = true", [target, tx.actor.email]);
    await writeAuditEvent(tx, { eventType: "marketing.posts_a_week_changed", entityType: "organisation", entityId: tx.organisationId, details: { was, now: target } });
  }
  return target;
}

/** This week's balance and target, for an AI choosing what to write next. */
export async function readThisWeek(tx: OrgTx): Promise<Balance & { target: number | null }> {
  const target = await getPostsAWeek(tx);
  const today = todayIsoDate();
  const week = weekOf(today);
  const { rows } = await tx.query<BalancePost>(
    `select status, job, social_proof as "socialProof", made_as as "madeAs", planned_on::text as "plannedOn", posted_on::text as "postedOn"
       from marketing_posts where coalesce(posted_on, planned_on) between $1 and $2`,
    [shiftDays(week[0], -7), week[6]],
  );
  return { ...weekBalance(rows, today, today), target };
}
