import { json, route, searchParams } from "@/lib/api/http";
import { analyticsMember } from "@/lib/analytics/http";
import { listTikTokAccounts } from "@/lib/analytics/tiktok";

/** GET: the ad accounts the TikTok sign-in can see, to choose (TTK2). Admins and owners. */
export const GET = route(async (request) => {
  const { organisation, actor } = await analyticsMember(request, searchParams(request).get("organisationId"), "admin");
  return json({ accounts: await listTikTokAccounts(organisation, actor) });
});
