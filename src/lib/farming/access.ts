import { ALL_FARM_ROLES, canSeeFarm, farmScope } from "@/lib/people/farm-scope";
import { writeAuditEvent } from "@/lib/audit";
import { isRole } from "@/lib/auth/roles";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";

// What the books need too (notes on a farm record) is in people/farm-scope.ts; the farm side reads it all from here.
export { ALL_FARM_ROLES, canSeeFarm, type FarmScope, farmScope, requireRecordAccess, visibleFarmIds } from "@/lib/people/farm-scope";

/** A farm the person can't see is "not found", so its existence isn't given away. */
export async function requireFarmAccess(tx: OrgTx, farmId: string, notFound = "Farm not found."): Promise<void> {
  if (!(await canSeeFarm(tx, farmId))) throw new NotFoundError(notFound);
}

/** The paddock's farm must be one the person can see. */
export async function requirePaddockAccess(tx: OrgTx, paddockId: string): Promise<void> {
  const row = await tx.query<{ farm_id: string }>("select farm_id::text from paddocks where id = $1", [paddockId]);
  if (!row.rows[0] || !(await canSeeFarm(tx, row.rows[0].farm_id))) throw new NotFoundError("Paddock not found.");
}

/** For what spans every farm (adding a farm, the farm notebook, Analytics' farm tables). */
export async function requireAllFarms(tx: OrgTx, what: string): Promise<void> {
  if (!(await farmScope(tx)).all) throw new ForbiddenError(`${what} is only for members who see every farm. An owner or admin can change which farms you see.`);
}

// Assignments ---------------------------------------------------------------------------------

export type MemberFarmAccess = {
  userId: string;
  /** "all": every farm; "farms": only `farmIds`; "unassigned": no choice made yet (no farms while there are two or more). */
  access: "all" | "farms" | "unassigned";
  farmIds: string[];
};

export async function listMemberFarmAccess(tx: OrgTx): Promise<MemberFarmAccess[]> {
  const scopes = await tx.query<{ user_id: string; all_farms: boolean }>("select user_id::text, all_farms from farm_member_scopes order by user_id");
  const farms = await tx.query<{ user_id: string; farm_id: string }>("select user_id::text, farm_id::text from farm_member_farms order by user_id, farm_id");
  return scopes.rows.map((row) => ({
    userId: row.user_id,
    access: row.all_farms ? "all" : "farms",
    farmIds: farms.rows.filter((farm) => farm.user_id === row.user_id).map((farm) => farm.farm_id),
  }));
}

/**
 * Sets which farms a member works on (FMA2). `role` is the member's role,
 * from the core database: owners and admins always see every farm, so
 * nothing is stored for them. Only owners and admins may call this (the
 * route checks).
 */
export async function setMemberFarmAccess(
  tx: OrgTx,
  input: { userId: unknown; role: unknown; access: unknown; farmIds?: unknown },
): Promise<MemberFarmAccess[]> {
  const userId = typeof input.userId === "string" && /^[0-9a-f-]{36}$/i.test(input.userId) ? input.userId.toLowerCase() : null;
  if (!userId) throw new ValidationError("Choose a member.");
  if (!isRole(input.role)) throw new ValidationError("That member's role isn't known.");
  if (ALL_FARM_ROLES.includes(input.role)) throw new ValidationError("Owners and admins see every farm.");
  if (input.access !== "all" && input.access !== "farms" && input.access !== "unassigned") throw new ValidationError("Choose all farms, some farms or not yet.");
  await tx.query("delete from farm_member_scopes where user_id = $1", [userId]);
  let farmIds: string[] = [];
  if (input.access !== "unassigned") {
    await tx.query("insert into farm_member_scopes (user_id, all_farms, updated_by_email) values ($1, $2, $3)", [userId, input.access === "all", tx.actor.email]);
  }
  if (input.access === "farms") {
    farmIds = Array.isArray(input.farmIds) ? [...new Set(input.farmIds.map(String))] : [];
    const found = await tx.query<{ id: string }>("select id::text from farms where id = any($1::bigint[])", [farmIds.filter((id) => /^[1-9]\d{0,17}$/.test(id))]);
    if (found.rows.length !== farmIds.length) throw new ValidationError("One of those farms wasn't found.");
    for (const farmId of farmIds) await tx.query("insert into farm_member_farms (user_id, farm_id) values ($1, $2)", [userId, farmId]);
  }
  // A remembered farm they can no longer see is forgotten; it's also checked on every read.
  if (input.access !== "all") await tx.query("delete from farm_last_used where user_id = $1 and not (farm_id = any($2::bigint[]))", [userId, farmIds]);
  // So does sharing their location with a farm they no longer work on.
  if (input.access !== "all") await endLocationSharing(tx, userId, farmIds, "no_farm_access");
  await writeAuditEvent(tx, { eventType: "farming.member_farms_set", entityType: "user", entityId: userId, details: { access: input.access, farmIds } });
  return listMemberFarmAccess(tx);
}

/** When someone leaves the organisation, their farm assignments go too. */
export async function forgetMemberFarmAccess(tx: OrgTx, userId: string): Promise<void> {
  await tx.query("delete from farm_member_scopes where user_id = $1", [userId]);
  await tx.query("delete from farm_last_used where user_id = $1", [userId]);
  await endLocationSharing(tx, userId, null, "left_organisation");
}

/**
 * Ends a member's location sharing with any farm
 * outside `keepFarmIds` (null: every farm), deleting their position. Here
 * rather than in locations.ts so the two modules don't import each other.
 */
async function endLocationSharing(tx: OrgTx, userId: string, keepFarmIds: string[] | null, reason: string): Promise<void> {
  const ended = await tx.query<{ farm_id: string }>(
    "delete from farm_location_shares where user_id = $1 and ($2::bigint[] is null or not (farm_id = any($2::bigint[]))) returning farm_id::text",
    [userId, keepFarmIds],
  );
  for (const row of ended.rows) {
    await writeAuditEvent(tx, { eventType: "farming.location_sharing_stopped", entityType: "farm", entityId: row.farm_id, details: { reason, userId } });
  }
}
