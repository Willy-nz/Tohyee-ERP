import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { sendPaddocksToOpenpasture } from "@/lib/virtual-fencing/service";

type Context = { params: Promise<{ farmId: string }> };

/** Sends the chosen paddocks' names and outlines to openpasture (`paddockIds`), on a button press (VF4-VF6). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const body = await readJson(request);
  const sent = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => sendPaddocksToOpenpasture(tx, farmId, { paddockIds: body.paddockIds }));
  return json(sent);
});
