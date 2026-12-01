import { json, route, searchParams, withFarmWork } from "@/lib/api/http";
import { getHerdTest } from "@/lib/farming/herd-tests";

type Context = { params: Promise<{ herdTestId: string }> };

/** GET: one herd test with each cow's result (HT3). */
export const GET = route<Context>(async (request, context) => {
  const { herdTestId } = await context.params;
  const test = await withFarmWork(request, searchParams(request).get("organisationId"), "read", (tx) => getHerdTest(tx, herdTestId));
  return json(test);
});
