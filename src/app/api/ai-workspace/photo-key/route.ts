import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { newPhoneKey, phoneHash } from "@/lib/ai-workspace/phone-photo";
import { coreQuery } from "@/lib/db/transactions";
import { ForbiddenError } from "@/lib/errors";

async function owner(request: Request) {
  const { organisationId } = await readJson(request);
  return withOrganisation(request, organisationId, "bookkeeper", (tx, { auth, membership }) => {
    if (membership.organisation.demo) throw new ForbiddenError("Phone uploads are unavailable in the demo.");
    return Promise.resolve([auth.user.id, tx.organisationId]);
  });
}

export const POST = route(async (request) => {
  const ids = await owner(request);
  const key = newPhoneKey();
  await coreQuery(
    `insert into phone_photo_keys (user_id, organisation_id, token_hash, expires_at)
     values ($1, $2, $3, now() + interval '180 days')
     on conflict (user_id, organisation_id) do update set token_hash = excluded.token_hash,
       expires_at = excluded.expires_at, window_start = now(), uploads = 0`,
    [...ids, phoneHash("Bearer " + key)],
  );
  return json({ key }, { status: 201 });
});

export const DELETE = route(async (request) => {
  await coreQuery("delete from phone_photo_keys where user_id = $1 and organisation_id = $2", await owner(request));
  return json({ revoked: true });
});
