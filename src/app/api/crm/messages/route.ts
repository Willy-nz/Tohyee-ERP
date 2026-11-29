import { json, route, searchParams, withCrm } from "@/lib/api/http";
import { listConversations } from "@/lib/social/service";

/** Instagram and Facebook Page conversations, latest first (SM2): `search`, `platform`, `unlinked`, `before`. Whoever the organisation lets see messages (SM3). */
export const GET = route(async (request) => {
  const params = searchParams(request);
  const list = await withCrm(request, params.get("organisationId"), "read", (tx, { scope }) =>
    listConversations(tx, { search: params.get("search"), platform: params.get("platform"), unlinked: params.get("unlinked"), before: params.get("before"), scope }),
  );
  return json(list);
});
