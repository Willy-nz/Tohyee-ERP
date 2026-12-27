import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { changeEvent, removeEvent } from "@/lib/shared-calendar/events";

type Context = { params: Promise<{ eventId: string }> };

/** PATCH { organisationId, version, ...what changed } (SC6). */
export const PATCH = route<Context>(async (request, context) => {
  const { eventId } = await context.params;
  const body = await readJson(request);
  const event = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => changeEvent(tx, eventId, body));
  return json({ event });
});

/** DELETE ?organisationId=&version=&onDate=: the event, or just one date of a repeat (SC4). */
export const DELETE = route<Context>(async (request, context) => {
  const { eventId } = await context.params;
  const params = searchParams(request);
  await withOrganisation(request, params.get("organisationId"), "bookkeeper", (tx) => removeEvent(tx, eventId, { version: params.get("version"), onDate: params.get("onDate") }));
  return json({ removed: true });
});
