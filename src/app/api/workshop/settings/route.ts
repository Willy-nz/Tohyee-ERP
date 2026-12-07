import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getWorkshopSettings, updateJobSettings } from "@/lib/workshop/jobs";

/** GET: whether Workshop is on, and the standing notes that start a casting or plating batch's note (WK1). */
export const GET = route(async (request) => {
  const settings = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getWorkshopSettings(tx));
  return json({ settings });
});

/** PATCH: turns Workshop on or off (`enabled`), or changes the standing notes (`castingNote`, `platingNote`), the costing accounts, or the usual turnaround (`pieceWeeks`, `platedExtraWeeks`, `kitWorkingDays`, WKD1). Admins (WK1). */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  const settings = await withOrganisation(request, body.organisationId, "admin", (tx) => updateJobSettings(tx, { enabled: body.enabled, castingNote: body.castingNote, platingNote: body.platingNote, wipAccountCode: body.wipAccountCode, costAccountCode: body.costAccountCode, pieceWeeks: body.pieceWeeks, platedExtraWeeks: body.platedExtraWeeks, kitWorkingDays: body.kitWorkingDays }));
  return json({ settings });
});
