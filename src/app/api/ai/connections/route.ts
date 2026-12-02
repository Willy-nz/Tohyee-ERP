import { roleMayUseAi } from "@/lib/ai/farm-staff";
import { addOrganisationToConnection, joinableConnections } from "@/lib/ai/oauth/connection-organisations";
import { json, readJson, requireAuth, route, searchParams } from "@/lib/api/http";
import { requireOrganisationRole } from "@/lib/auth/guard";
import { ForbiddenError } from "@/lib/errors";
import { parseOrganisationId } from "@/lib/organisations/registry";

async function requireAiMember(auth: Awaited<ReturnType<typeof requireAuth>>, organisationId: string) {
  const membership = await requireOrganisationRole(auth, organisationId, "farm_worker");
  if (!roleMayUseAi(membership.role)) throw new ForbiddenError("AI apps need the farm staff or viewer role or higher in this organisation.");
  return membership;
}

/**
 * GET ?organisationId=: the signed-in person's own working AI app sign-ins
 * that don't reach this organisation yet, so it can be added to one.
 */
export const GET = route(async (request) => {
  const auth = await requireAuth(request);
  const organisationId = parseOrganisationId(searchParams(request).get("organisationId"));
  await requireAiMember(auth, organisationId);
  return json({ connections: await joinableConnections(auth, organisationId) });
});

/**
 * POST { organisationId, connectionGroup, accessLevel, confirmFullAccess? }:
 * adds this organisation to one of the person's AI app sign-ins, at a
 * level checked as at sign-in. The app sees it straight away.
 */
export const POST = route(async (request) => {
  const auth = await requireAuth(request);
  const body = await readJson(request);
  const organisationId = parseOrganisationId(body.organisationId);
  await requireAiMember(auth, organisationId);
  return json(await addOrganisationToConnection(auth, organisationId, body), { status: 201 });
});
