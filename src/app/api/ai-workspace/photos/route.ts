import { json, route } from "@/lib/api/http";
import { assertRemoteAllowed } from "@/lib/auth/remote";
import { roleAtLeast } from "@/lib/auth/roles";
import { addAiFile } from "@/lib/ai-workspace/files";
import { parsePhoto, phoneHash } from "@/lib/ai-workspace/phone-photo";
import { withOrganisationTransaction } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { ForbiddenError, TooManyRequestsError, UnauthorizedError } from "@/lib/errors";
import { getMembership } from "@/lib/organisations/registry";

// No cookie fallback. The phone cannot choose a user, destination or job.
export const POST = route(async (request) => {
  const hash = phoneHash(request.headers.get("authorization"));
  await assertRemoteAllowed(request.headers);
  const invalid = () => new UnauthorizedError("Make a new photo key in Files for the AI.");
  const user = (await coreQuery<{ user_id: string; organisation_id: string; email: string }>(
    `select k.user_id, k.organisation_id, u.email from phone_photo_keys k join users u on u.id = k.user_id
     where k.token_hash = $1 and k.expires_at > now() and u.is_active`, [hash],
  )).rows[0];
  if (!user) throw invalid();
  // Reserve capacity before reading the body, including failed attempts.
  const allowed = await coreQuery(
    `update phone_photo_keys set
       uploads = case when window_start <= now() - interval '1 hour' then 1 else uploads + 1 end,
       window_start = case when window_start <= now() - interval '1 hour' then now() else window_start end
     where token_hash = $1 and (uploads < 100 or window_start <= now() - interval '1 hour')`, [hash],
  );
  if (!allowed.rowCount) throw new TooManyRequestsError("Up to 100 photos an hour. Try later.");
  const photo = await parsePhoto(request);
  const membership = await getMembership(user.organisation_id, user.user_id);
  if (!membership?.organisation.isActive || membership.organisation.demo || !roleAtLeast(membership.role, "bookkeeper")) throw new ForbiddenError();
  if (!(await coreQuery("select 1 from phone_photo_keys k join users u on u.id = k.user_id where k.token_hash = $1 and k.expires_at > now() and u.is_active", [hash])).rowCount) throw invalid();
  const file = await withOrganisationTransaction(
    membership.organisation,
    { userId: user.user_id, email: user.email, role: membership.role, via: "Phone photo upload" },
    (tx) => addAiFile(tx, photo),
  );
  return json({ uploaded: true, uploadId: file.id }, { status: 201 });
});
