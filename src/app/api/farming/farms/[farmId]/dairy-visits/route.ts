import { json, readJson, route, searchParams, withFarmWork, withOrganisation } from "@/lib/api/http";
import { bookDairyVisit, listDairyVisits } from "@/lib/farming/dairy-visits";
import { requireIdempotencyKey } from "@/lib/validation";

type Context = { params: Promise<{ farmId: string }> };

/** GET: the farm's booked dairy visits, the latest day first; `includeRemoved=true` adds removed ones (DV5). */
export const GET = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const query = searchParams(request);
  const visits = await withFarmWork(request, query.get("organisationId"), "read", (tx) => listDairyVisits(tx, { farmId, includeRemoved: query.get("includeRemoved") }));
  return json({ visits });
});

/** POST: saves a booked visit from its notice, bookkeepers and up (DV1, DV2). */
export const POST = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const body = await readJson(request);
  const key = body.idempotencyKey === undefined || body.idempotencyKey === null || body.idempotencyKey === "" ? null : requireIdempotencyKey(body.idempotencyKey);
  const saved = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    bookDairyVisit(tx, {
      farmId,
      supplyNumber: body.supplyNumber,
      bookedOn: body.bookedOn,
      bookedTime: body.bookedTime,
      assessor: body.assessor,
      covers: body.covers,
      uploadBy: body.uploadBy,
      rescheduleBy: body.rescheduleBy,
      note: body.note,
      readyItems: body.readyItems,
      source: "typed",
      operationKey: key ? `screen:${key}` : null,
    }),
  );
  return json(saved, { status: saved.created ? 201 : 200 });
});
