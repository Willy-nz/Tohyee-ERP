import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listAccountTreatments, requireIncomeYear, setAccountTreatment } from "@/lib/tax/income/service";

/** GET: how each income and expense account counts for income tax, in an income year or by the latest settings (owners and admins; ITX2). */
export const GET = route(async (request) => {
  const params = searchParams(request);
  const year = params.get("incomeYear");
  const treatments = await withOrganisation(request, params.get("organisationId"), "admin", (tx) => listAccountTreatments(tx, year ? requireIncomeYear(year) : undefined));
  return json({ treatments });
});

/** PUT: sets an account's income tax treatment from an income year on (owners and admins; ITX2, ITX75). */
export const PUT = route(async (request) => {
  const body = await readJson(request);
  const treatment = await withOrganisation(request, body.organisationId, "admin", (tx) =>
    setAccountTreatment(tx, { incomeYear: body.incomeYear, accountId: body.accountId, treatment: body.treatment, businessUsePercent: body.businessUsePercent }),
  );
  return json({ treatment });
});
