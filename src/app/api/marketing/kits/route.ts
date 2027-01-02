import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listKits, saveLeaveOut, tickKit } from "@/lib/marketing/kits";

/** GET: customers who bought a kit and no piece since (MKT50). */
export const GET = route(async (request) => json(await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => listKits(tx))));

/** PATCH: ticks an order as already ordered (`connectionId`, `orderId`, `ordered`), or changes the names to `leaveOut`. */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  return json(
    await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
      body.leaveOut !== undefined ? saveLeaveOut(tx, body.leaveOut) : tickKit(tx, { connectionId: body.connectionId, orderId: body.orderId, ordered: body.ordered }),
    ),
  );
});
