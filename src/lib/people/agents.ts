import { coreQuery } from "@/lib/db/transactions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A person and their agent accounts count as one person wherever a rule
 * says nobody approves their own work (AGT8). The people behind any of
 * `userIds` that are agent accounts (none for ids that are people).
 */
export async function personsBehindAgents(userIds: ReadonlyArray<string | null | undefined>): Promise<string[]> {
  const ids = userIds.filter((id): id is string => typeof id === "string" && UUID.test(id));
  if (ids.length === 0) return [];
  const found = await coreQuery<{ id: string }>("select agent_of_user_id::text as id from users where id = any($1::uuid[]) and agent_of_user_id is not null", [ids]);
  return found.rows.map((row) => row.id);
}
