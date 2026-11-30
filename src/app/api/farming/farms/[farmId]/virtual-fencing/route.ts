import { json, readJson, route, searchParams, withFarmWork, withOrganisation } from "@/lib/api/http";
import { connectVirtualFencing, disconnectVirtualFencing, getVirtualFencing } from "@/lib/virtual-fencing/service";

type Context = { params: Promise<{ farmId: string }> };

/** GET: the farm's openpasture connection, its herds, collars and open alerts read just now, and the paddocks against it (VF2-VF4, VF8). Farm staff and up. */
export const GET = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const status = await withFarmWork(request, searchParams(request).get("organisationId"), "read", (tx) => getVirtualFencing(tx, farmId));
  return json(status);
});

/** Connects the farm to openpasture (`address`, `token`), or changes them, once openpasture answers (VF1). Admins. */
export const PUT = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const body = await readJson(request);
  const status = await withOrganisation(request, body.organisationId, "admin", (tx) => connectVirtualFencing(tx, farmId, { address: body.address, token: body.token }));
  return json(status);
});

/** Disconnects: Tohyee forgets the address and token; openpasture is left as it is (VF7). Admins. */
export const DELETE = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const status = await withOrganisation(request, searchParams(request).get("organisationId"), "admin", (tx) => disconnectVirtualFencing(tx, farmId));
  return json(status);
});
