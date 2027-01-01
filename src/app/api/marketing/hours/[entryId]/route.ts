import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { changeHours, readHours, removeHours } from "@/lib/marketing/hours";

type Context = { params: Promise<{ entryId: string }> };

/** PATCH: stops the person's own clock (`stop`), or changes `startedAt`, `endedAt` or `note` (MKT32). */
export const PATCH = route<Context>(async (request, context) => {
  const { entryId } = await context.params;
  const body = await readJson(request);
  const hours = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    await changeHours(tx, entryId, body);
    return readHours(tx);
  });
  return json({ hours });
});

/** DELETE: removes one of the person's own. */
export const DELETE = route<Context>(async (request, context) => {
  const { entryId } = await context.params;
  const hours = await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", async (tx) => {
    await removeHours(tx, entryId);
    return readHours(tx);
  });
  return json({ hours });
});
