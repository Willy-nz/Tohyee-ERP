import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listRates, setRate } from "@/lib/workshop/rates";

/** GET: what a caster or plater usually charges, for estimating a batch (WKE1). */
export const GET = route(async (request) => {
  const rates = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => listRates(tx));
  return json({ rates });
});

/** POST: adds a usual rate, or changes one (`rateId`): `label`, `batchKind`, `finish`, `metal`, `basis`, `amount` before GST. Admins. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const rate = await withOrganisation(request, body.organisationId, "admin", (tx) =>
    setRate(tx, { rateId: body.rateId, label: body.label, batchKind: body.batchKind, finish: body.finish, metal: body.metal, basis: body.basis, amount: body.amount }),
  );
  return json({ rate });
});
