import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { addDividend, findDividends } from "@/lib/tax/income/dividends";

/** GET: dividends the books show for an income year that aren't listed yet, to check and add (owners and admins; ITX83). */
export const GET = route(async (request) => {
  const params = searchParams(request);
  const found = await withOrganisation(request, params.get("organisationId"), "admin", (tx) => findDividends(tx, params.get("incomeYear")));
  return json({ found });
});

/** POST: lists a dividend received (owners and admins; ITX83). Nothing posts. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const result = await withOrganisation(request, body.organisationId, "admin", (tx) =>
    addDividend(tx, {
      idempotencyKey: body.idempotencyKey,
      incomeYear: body.incomeYear,
      paidOn: body.paidOn,
      company: body.company,
      netReceived: body.netReceived,
      imputationCredit: body.imputationCredit,
      rwt: body.rwt,
      booked: body.booked,
    }),
  );
  return json(result, { status: result.created ? 201 : 200 });
});
