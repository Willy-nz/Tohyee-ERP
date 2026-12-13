import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { shopifyLedger } from "@/lib/sales-platforms/shopify-ledger";

type Context = { params: Promise<{ connectionId: string }> };

export const GET = route<Context>(async (request, context) => {
  const { connectionId } = await context.params;
  const params = searchParams(request);
  return json(await withOrganisation(request, params.get("organisationId"), "viewer", tx =>
    shopifyLedger(tx, connectionId, params.get("from"), params.get("to")),
  ));
});
