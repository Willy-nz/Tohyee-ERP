import { createAgentAccount, listAgentAccounts, MAX_AGENT_ACCOUNTS } from "@/lib/ai/agents";
import { json, readJson, requireAuth, route } from "@/lib/api/http";

/**
 * GET: the signed-in person's own AI agent accounts (AGT1): the accounts
 * their AI works as, each with the organisations it's a member of.
 */
export const GET = route(async (request) => {
  const auth = await requireAuth(request);
  return json({ agents: await listAgentAccounts(auth), maxAgents: MAX_AGENT_ACCOUNTS });
});

/** POST { name }: makes an agent account for the signed-in person. Nothing uses it until a key or AI app sign-in is made for it. */
export const POST = route(async (request) => {
  const auth = await requireAuth(request);
  const body = await readJson(request);
  return json({ agent: await createAgentAccount(auth, { name: body.name }) }, { status: 201 });
});
