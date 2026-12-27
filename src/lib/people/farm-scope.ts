import type { Role } from "@/lib/auth/roles";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError } from "@/lib/errors";

/*
 * Which farms a member may see and record for (FA-series examples FMA1-FMA8, 21 October 2026: "Yes, assigned farms only"). Enforced here, in the services every route, farm app, AI tool and
 * Home card goes through; the farm selector on screens is only a convenience.
 *
 * - Owners and admins see every farm.
 * - With fewer than two farms (archived ones count) there's nothing to keep
 *   apart, and everyone sees the farm.
 * - Otherwise viewers and bookkeepers see "all farms" if given that, else only
 *   the farms they're assigned to, and none until they're assigned.
 * - Work Tohyee does by itself (no person) sees every farm.
 * - A person whose role isn't known here is treated like a viewer: assigned
 *   farms only.
 */

export const ALL_FARM_ROLES: readonly Role[] = ["owner", "admin"];

export type FarmScope = { all: true } | { all: false; farmIds: ReadonlySet<string> };

const scopes = new WeakMap<object, Promise<FarmScope>>();

async function loadScope(tx: OrgTx): Promise<FarmScope> {
  // An AI agent account works on the farms its person can see (AGT7): their role and their farms decide.
  const { userId, role } = tx.actor.agentOf ?? tx.actor;
  if (!userId) return { all: true };
  if (role && ALL_FARM_ROLES.includes(role)) return { all: true };
  const farms = await tx.query<{ n: number }>("select count(*)::int as n from farms");
  if (farms.rows[0].n < 2) return { all: true };
  const scope = await tx.query<{ all_farms: boolean }>("select all_farms from farm_member_scopes where user_id = $1", [userId]);
  if (scope.rows[0]?.all_farms) return { all: true };
  const assigned = await tx.query<{ farm_id: string }>("select farm_id::text from farm_member_farms where user_id = $1", [userId]);
  return { all: false, farmIds: new Set(assigned.rows.map((row) => row.farm_id)) };
}

/** The acting person's farms, worked out once per transaction. */
export function farmScope(tx: OrgTx): Promise<FarmScope> {
  let scope = scopes.get(tx);
  if (!scope) {
    scope = loadScope(tx);
    scopes.set(tx, scope);
  }
  return scope;
}

export async function canSeeFarm(tx: OrgTx, farmId: string): Promise<boolean> {
  const scope = await farmScope(tx);
  return scope.all || scope.farmIds.has(farmId);
}

/** Null when every farm is visible, else the visible farms' ids (perhaps none), for `farm_id = any($n::bigint[])`. */
export async function visibleFarmIds(tx: OrgTx): Promise<string[] | null> {
  const scope = await farmScope(tx);
  return scope.all ? null : [...scope.farmIds];
}

const FARM_TABLES = ["pasture_readings", "grazings", "supplements_fed", "soil_tests", "soil_samples", "fertiliser_plans", "dairy_assessments"] as const;

/** A record on a farm-scoped table (by id) must be on a farm the person can see; otherwise it's "not found". */
export async function requireRecordAccess(tx: OrgTx, table: (typeof FARM_TABLES)[number], id: string, notFound: string): Promise<void> {
  if (!FARM_TABLES.includes(table)) throw new Error(`Not a farm table: ${table}`);
  const row = await tx.query<{ farm_id: string }>(`select farm_id::text from ${table} where id = $1`, [id]);
  if (row.rows[0] && !(await canSeeFarm(tx, row.rows[0].farm_id))) throw new NotFoundError(notFound);
}
