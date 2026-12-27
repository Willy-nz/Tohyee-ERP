import { json, readJson, route } from "@/lib/api/http";
import { withCrm } from "@/lib/crm/http";
import { previewReassignment } from "@/lib/crm/reassign";

/** Every record that would move from `fromUserId` (or "none") to `toUserId`. Changes nothing. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const preview = await withCrm(request, body.organisationId, "write", (tx, { scope }) => previewReassignment(tx, body, scope));
  return json({ preview });
});
