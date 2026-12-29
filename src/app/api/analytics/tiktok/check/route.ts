import { json, route, searchParams } from "@/lib/api/http";
import { analyticsMember } from "@/lib/analytics/http";
import { checkTikTokSetup } from "@/lib/analytics/tiktok";

/** GET: Check setup (TTK8): each part of the TikTok setup, and plainly what to fix. Admins and owners. */
export const GET = route(async (request) => {
  const { organisation, actor } = await analyticsMember(request, searchParams(request).get("organisationId"), "admin");
  return json({ checks: await checkTikTokSetup(organisation, actor) });
});
