import { json, readJson, route } from "@/lib/api/http";
import { withCrm } from "@/lib/crm/http";
import { startLeadFromConversation } from "@/lib/social/service";

type Context = { params: Promise<{ conversationId: string }> };

/** Starts a lead from the conversation and links them (SM10); a second press returns the same lead. */
export const POST = route<Context>(async (request, context) => {
  const { conversationId } = await context.params;
  const body = await readJson(request);
  const result = await withCrm(request, body.organisationId, "write", (tx, { scope }) => startLeadFromConversation(tx, conversationId, scope));
  return json(result, { status: result.created ? 201 : 200 });
});
