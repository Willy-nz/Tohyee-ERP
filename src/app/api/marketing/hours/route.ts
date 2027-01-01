import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { addHours, readHours, saveHoursLimit, startClock } from "@/lib/marketing/hours";

/** GET: the signed-in person's own hours this week (MKT32). Nobody can ask for anyone else's. */
export const GET = route(async (request) => json({ hours: await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => readHours(tx)) }));

/** POST: starts the clock, or adds time by hand with `startedAt` and `endedAt`. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const hours = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    await (body.startedAt === undefined ? startClock(tx, body) : addHours(tx, body));
    return readHours(tx);
  });
  return json({ hours }, { status: 201 });
});

/** PATCH: the hours a week to stay under (`hoursAWeek`). */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  const hours = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    await saveHoursLimit(tx, body.hoursAWeek);
    return readHours(tx);
  });
  return json({ hours });
});
