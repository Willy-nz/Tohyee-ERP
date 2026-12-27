import type { DbClient } from "@/lib/db/transactions";

/**
 * Stops every AI key and farm app key a person made, in every organisation: when their
 * password is changed or reset, their two-step sign-in is reset, or a server
 * admin removes their Google sign-in, a key made by whoever
 * had their account shouldn't keep working. AI app and PowerPoint add-in
 * connections are rows of ai_access_tokens too, so they (and their access and
 * refresh tokens) stop with the keys. Returns how many keys, connections and
 * farm app keys. Locks the person's row first.
 */
export async function revokeUserAiKeys(client: DbClient, userId: string): Promise<number> {
  // The person's row, locked first: a code being swapped for a connection holds it shared until it
  // commits, so that connection either ends here or its code is refused.
  await client.query("select 1 from users where id = $1 for update", [userId]);
  const revoked = await client.query("update ai_access_tokens set revoked_at = now() where user_id = $1 and revoked_at is null", [userId]);
  // Farm app keys (FA2) stop for the same reason; they're counted with the AI keys.
  const apps = await client.query("update farm_app_keys set revoked_at = now() where user_id = $1 and revoked_at is null", [userId]);
  // Calendar screens (SC9) stop too: whoever had the account may have set one up.
  await client.query("update calendar_screen_keys set revoked_at = now() where user_id = $1 and revoked_at is null", [userId]);
  // And the phone photo keys that send pictures to the AI's files.
  await client.query("delete from phone_photo_keys where user_id = $1", [userId]);
  // Connections are rows above, so they end too; a code handed out but not yet swapped for tokens stops as well.
  await client.query("update oauth_authorization_codes set used_at = now() where user_id = $1 and used_at is null", [userId]);
  return (revoked.rowCount ?? 0) + (apps.rowCount ?? 0);
}
