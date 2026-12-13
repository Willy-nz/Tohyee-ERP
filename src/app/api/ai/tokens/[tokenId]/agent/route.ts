import { moveAiTokenToAgent, parseAgentChoice } from "@/lib/ai/agents";
import { json, readJson, requireAuth, route } from "@/lib/api/http";
import { requireOrganisationRole } from "@/lib/auth/guard";
import { parseOrganisationId } from "@/lib/organisations/registry";

type Context = { params: Promise<{ tokenId: string }> };

/**
 * POST { organisationId, agent?: { id } | { name } }: moves one of the
 * signed-in person's own keys or AI app sign-ins that still works as them
 * to an AI agent account (AGT10): one they have, or one by name (left out,
 * named after the key or app). An app's sign-in moves in every
 * organisation it reaches.
 */
export const POST = route<Context>(async (request, context) => {
  const { tokenId } = await context.params;
  const auth = await requireAuth(request);
  const body = await readJson(request);
  const organisationId = parseOrganisationId(body.organisationId);
  await requireOrganisationRole(auth, organisationId, "farm_worker");
  return json(await moveAiTokenToAgent(auth, organisationId, tokenId, parseAgentChoice(body.agent) ?? {}));
});
