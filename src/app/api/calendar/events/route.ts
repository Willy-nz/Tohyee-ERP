import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { addEvent, sharedCalendar } from "@/lib/shared-calendar/events";

/** GET ?organisationId=&from=&to=: the shared calendar's events and Workshop due days (SC1, SC5). */
export const GET = route(async (request) => {
  const params = searchParams(request);
  return json(await withOrganisation(request, params.get("organisationId"), "viewer", (tx) => sharedCalendar(tx, { from: params.get("from"), to: params.get("to") })));
});

/** POST { organisationId, idempotencyKey, title, label, date, endDate?, startTime?, endTime?, notes?, repeat?, repeatUntil? } (SC1-SC3). */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const event = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => addEvent(tx, body));
  return json({ event }, { status: 201 });
});
