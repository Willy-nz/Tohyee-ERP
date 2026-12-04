import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { removeReadyItem } from "@/lib/farming/dairy-visits";

type Context = { params: Promise<{ itemId: string }> };

/** POST: takes a thing off a booked visit's list (DV4). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { itemId } = await context.params;
  const body = await readJson(request);
  const readyItems = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => removeReadyItem(tx, itemId));
  return json({ readyItems });
});
