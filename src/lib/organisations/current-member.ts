import { coreQuery } from "@/lib/db/transactions";
import { memberAccessCurrentSql } from "@/lib/organisations/registry";

/*
 * For jobs that act for a person while they're not signed in, such as reading
 * a mailbox they connected: whether that person could still use the
 * organisation themselves right now.
 */

const isUserId = (userId: string) => /^[0-9a-f-]{36}$/i.test(userId);

/** A member whose access dates are current and whose login is on. */
export async function isCurrentMember(organisationId: string, userId: string): Promise<boolean> {
  if (!isUserId(userId)) return false;
  const found = await coreQuery(
    `select 1 from organisation_members m join users u on u.id = m.user_id
      where m.organisation_id = $1 and m.user_id = $2 and u.is_active and ${memberAccessCurrentSql("m")}`,
    [organisationId, userId],
  );
  return found.rows.length > 0;
}

/** No longer a member at all, rather than between access dates or waiting to join. */
export async function hasLeftOrganisation(organisationId: string, userId: string): Promise<boolean> {
  if (!isUserId(userId)) return true;
  const found = await coreQuery(
    `select 1 from organisation_members where organisation_id = $1 and user_id = $2
     union all select 1 from organisation_waiting_members where organisation_id = $1 and user_id = $2`,
    [organisationId, userId],
  );
  return found.rows.length === 0;
}
