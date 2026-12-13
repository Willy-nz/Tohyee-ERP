import { organisationAiStatus, requireRecentAiRecoverySignIn, setOrganisationAiStop } from "@/lib/ai/emergency-stop";
import { json, readJson, requireAuth, route, searchParams } from "@/lib/api/http";
import { requireOrganisationRole } from "@/lib/auth/guard";
import { ValidationError } from "@/lib/errors";
import { parseOrganisationId } from "@/lib/organisations/registry";

export const GET = route(async (request) => {
  const auth = await requireAuth(request);
  const organisationId = parseOrganisationId(searchParams(request).get("organisationId"));
  await requireOrganisationRole(auth, organisationId, "admin");
  return json({ status: await organisationAiStatus(organisationId) });
});

export const POST = route(async (request) => {
  const auth = await requireAuth(request);
  const body = await readJson(request);
  const organisationId = parseOrganisationId(body.organisationId);
  await requireOrganisationRole(auth, organisationId, "admin");
  if (typeof body.stopped !== "boolean") throw new ValidationError("Choose whether to stop AI.");
  if (!body.stopped) await requireRecentAiRecoverySignIn(auth.sessionId, auth.user.id, organisationId);
  return json({ status: await setOrganisationAiStop({ userId: auth.user.id, email: auth.user.email }, organisationId, body.stopped) });
});
