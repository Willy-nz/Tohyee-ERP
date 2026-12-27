import { json, readJson, route, searchParams } from "@/lib/api/http";
import { withCrm } from "@/lib/crm/http";
import { linkConversation, readConversation } from "@/lib/social/service";

type Context = { params: Promise<{ conversationId: string }> };

/** One conversation, oldest first: the latest messages, or those before `before`. */
export const GET = route<Context>(async (request, context) => {
  const { conversationId } = await context.params;
  const params = searchParams(request);
  return json(await withCrm(request, params.get("organisationId"), "read", (tx, { scope }) => readConversation(tx, conversationId, { before: params.get("before"), scope })));
});

/** Links the conversation to a CRM person (`personId`) or lead (`leadId`), or unlinks it (both empty) (SM9). */
export const PATCH = route<Context>(async (request, context) => {
  const { conversationId } = await context.params;
  const body = await readJson(request);
  const conversation = await withCrm(request, body.organisationId, "write", (tx, { scope }) =>
    linkConversation(tx, conversationId, { personId: body.personId, leadId: body.leadId }, scope),
  );
  return json({ conversation });
});
