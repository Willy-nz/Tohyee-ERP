import { json, readJson, route, withFarmWork } from "@/lib/api/http";
import { setReadyItem } from "@/lib/farming/dairy-visits";

type Context = { params: Promise<{ itemId: string }> };

/** POST: ticks a thing as ready (`ready: true`, on a day) or takes the tick off (`ready: false`) (DV4). Farm staff and up. */
export const POST = route<Context>(async (request, context) => {
  const { itemId } = await context.params;
  const body = await readJson(request);
  const readyItems = await withFarmWork(request, body.organisationId, "record", (tx) => setReadyItem(tx, itemId, { ready: body.ready, on: body.on }));
  return json({ readyItems });
});
