import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listJobProducts, setJobProductKind } from "@/lib/workshop/jobs";

/** GET: each product on the shop's order lines, and whether its lines are pieces to make, kits or not jobs (WK2). */
export const GET = route(async (request) => {
  const products = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => listJobProducts(tx));
  return json({ products });
});

/** POST: says how a product's lines are treated (`productKey`, `kind`); its open jobs follow (WK2). Bookkeepers and up. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const result = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => setJobProductKind(tx, { productKey: body.productKey, kind: body.kind }));
  return json(result);
});
