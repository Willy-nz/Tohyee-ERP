import { updateAgentAccount } from "@/lib/ai/agents";
import { json, readJson, requireAuth, route } from "@/lib/api/http";

type Context = { params: Promise<{ agentId: string }> };

/**
 * POST { name?, isActive? }: renames one of the signed-in person's own AI
 * agent accounts, or turns it off or on (AGT9). Off, everything that works
 * as it stops at once, in every organisation.
 */
export const POST = route<Context>(async (request, context) => {
  const { agentId } = await context.params;
  const auth = await requireAuth(request);
  const body = await readJson(request);
  return json({ agent: await updateAgentAccount(auth, agentId, { name: body.name, isActive: body.isActive, revokeCredentials: body.revokeCredentials }) });
});
