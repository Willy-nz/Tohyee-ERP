import { json, readJson, requireAuth, route } from "@/lib/api/http";
import { requireServerAdmin } from "@/lib/auth/guard";
import { deleteBackupFile } from "@/lib/backups/service";

/**
 * Deletes one backup file from the backup folder (`file`, as the list names
 * it), to make room (BKL5). The newest backup of each database can't be
 * deleted. Server admins.
 */
export const POST = route(async (request) => {
  const auth = await requireAuth(request);
  requireServerAdmin(auth, request);
  const body = await readJson(request);
  return json(await deleteBackupFile(auth, body.file));
});
