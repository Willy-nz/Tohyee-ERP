import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { ForbiddenError } from "@/lib/errors";
import { listWorkPhotos, parseWorkPhotoAddress, parseWorkPhotoKey } from "@/lib/work-photos/client";
import { removeWorkPhotoLink, saveWorkPhotoLink } from "@/lib/work-photos/link";

/**
 * POST { organisationId, address, key }: links a BooBooHome after trying the
 * key (WPH1). One on this computer needs a server admin, so an organisation
 * can't make Tohyee knock on the server's own programs.
 */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const target = await withOrganisation(request, body.organisationId, "admin", async (_tx, { auth }) => {
    const { address, local } = parseWorkPhotoAddress(body.address);
    if (local && !auth.user.isServerAdmin) throw new ForbiddenError("Only a server admin can link a BooBooHome on this computer. Ask them, or use its https address.");
    return { address, key: parseWorkPhotoKey(body.key) };
  });
  await listWorkPhotos(target, null);
  await withOrganisation(request, body.organisationId, "admin", (tx) => saveWorkPhotoLink(tx, target));
  return json({ linked: true }, { status: 201 });
});

/** DELETE ?organisationId: forgets the link (WPH6). */
export const DELETE = route(async (request) => {
  await withOrganisation(request, searchParams(request).get("organisationId"), "admin", (tx) => removeWorkPhotoLink(tx));
  return json({ linked: false });
});
