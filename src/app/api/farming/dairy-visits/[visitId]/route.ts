import { json, readJson, route, searchParams, withFarmWork, withOrganisation } from "@/lib/api/http";
import { changeDairyVisit, getDairyVisit } from "@/lib/farming/dairy-visits";

type Context = { params: Promise<{ visitId: string }> };

/** GET: one booked visit with its list of things to have ready and what's still to put right (DV6). */
export const GET = route<Context>(async (request, context) => {
  const { visitId } = await context.params;
  const visit = await withFarmWork(request, searchParams(request).get("organisationId"), "read", (tx) => getDairyVisit(tx, visitId));
  return json(visit);
});

/** PATCH: changes a booked visit's day, time or details; only what's given changes (DV3). Bookkeepers and up. */
export const PATCH = route<Context>(async (request, context) => {
  const { visitId } = await context.params;
  const body = await readJson(request);
  const visit = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    changeDairyVisit(tx, visitId, { bookedOn: body.bookedOn, bookedTime: body.bookedTime, assessor: body.assessor, covers: body.covers, uploadBy: body.uploadBy, rescheduleBy: body.rescheduleBy, note: body.note }),
  );
  return json(visit);
});
