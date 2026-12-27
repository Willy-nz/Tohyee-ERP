import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { saveIncomeTaxYear } from "@/lib/tax/income/year-save";

/** PUT: what IRD has for an income year, typed in (owners and admins; ITX3-ITX6). */
export const PUT = route(async (request) => {
  const body = await readJson(request);
  const year = await withOrganisation(request, body.organisationId, "admin", (tx) =>
    saveIncomeTaxYear(tx, {
      incomeYear: body.incomeYear,
      assessedRit: body.assessedRit,
      returnFiledOn: body.returnFiledOn,
      lossesBroughtForward: body.lossesBroughtForward,
      taxCredits: body.taxCredits,
      imputationCredits: body.imputationCredits,
      imputationBasis: body.imputationBasis,
      rwtNotInIncome: body.rwtNotInIncome,
      overseasTaxPaid: body.overseasTaxPaid,
      imputationBroughtForward: body.imputationBroughtForward,
      otherIncome: body.otherIncome,
      multipleActivity: body.multipleActivity,
      version: body.version,
    }),
  );
  return json({ year });
});
