import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { analyticsMember } from "@/lib/analytics/http";
import { disconnectTikTok, dropTikTokTables, getTikTokStatus, listTikTokAccounts, saveTikTokChoice, startTikTokConnect } from "@/lib/analytics/tiktok";
import { requestOrigin } from "@/lib/crm/mail/origin";

/** GET: whether the TikTok app is saved, the connection and its last load. Anyone in the organisation. */
export const GET = route(async (request) => json(await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getTikTokStatus(tx))));

/** POST: starts signing in at TikTok. Body: { organisationId }. Admins and owners. Returns TikTok's sign-in address. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const origin = await requestOrigin(request);
  return json(await withOrganisation(request, body.organisationId, "admin", (tx) => startTikTokConnect(tx, origin)));
});

/**
 * PATCH: chooses the ad account and nightly loading. Body: { organisationId,
 * advertiserId?, reloadDaily? }. Checked against what TikTok lists for the
 * sign-in now; a different account drops the loaded tables. Admins and owners.
 */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  const { organisation, actor } = await analyticsMember(request, body.organisationId, "admin");
  const available = body.advertiserId === undefined ? null : await listTikTokAccounts(organisation, actor);
  const saved = await withOrganisation(request, body.organisationId, "admin", (tx) => saveTikTokChoice(tx, { advertiserId: body.advertiserId, reloadDaily: body.reloadDaily }, available));
  if (saved.startAgain) await dropTikTokTables(organisation.id);
  return json({ connection: saved.connection });
});

/** DELETE: disconnects, deleting the sign-in and the loaded TikTok tables. The saved app stays. Admins and owners. */
export const DELETE = route(async (request) => {
  const { organisation, actor } = await analyticsMember(request, searchParams(request).get("organisationId"), "admin");
  await disconnectTikTok(organisation, actor);
  return json({ ok: true });
});
