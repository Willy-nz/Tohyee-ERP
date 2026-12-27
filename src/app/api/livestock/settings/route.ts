import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { updateLivestockSettings } from "@/lib/livestock/movements";
import { getLivestockSettings } from "@/lib/reports/livestock-settings";

/** GET: whether livestock is on and its first income year. */
export const GET = route(async (request) => {
  const params = searchParams(request);
  const settings = await withOrganisation(request, params.get("organisationId"), "viewer", (tx) => getLivestockSettings(tx));
  return json({ settings });
});

/** Turns livestock on or off, sets the first income year, where the herd scheme revaluation goes, the reporting basis (LV28) and the accounts (LV12). Admins. */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  const settings = await withOrganisation(request, body.organisationId, "admin", (tx) =>
    updateLivestockSettings(tx, {
      enabled: body.enabled,
      firstYearStart: body.firstYearStart,
      revaluationTarget: body.revaluationTarget,
      reportingBasis: body.reportingBasis,
      assetAccount: body.assetAccount,
      currentAssetAccount: body.currentAssetAccount,
      valueChangeAccount: body.valueChangeAccount,
      revaluationAccount: body.revaluationAccount,
      reserveAccount: body.reserveAccount,
      rationsIncomeAccount: body.rationsIncomeAccount,
      drawingsAccount: body.drawingsAccount,
    }),
  );
  return json({ settings });
});
