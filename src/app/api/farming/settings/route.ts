import { json, readJson, route, searchParams, withOrganisation, withFarmWork } from "@/lib/api/http";
import { linzDataKeyState, setLinzDataKey } from "@/lib/farming/linz-keys";
import { getFarmingSettings, setFarmingEnabled, setImageryKey } from "@/lib/farming/paddocks";

/** GET: whether Farming is on, the aerial photo key, and whether a LINZ Data Service key is saved (never the key itself, LZ1). */
export const GET = route(async (request) => {
  const settings = await withFarmWork(request, searchParams(request).get("organisationId"), "read", async (tx) => ({ ...(await getFarmingSettings(tx)), linzDataKey: await linzDataKeyState(tx) }));
  return json({ settings });
});

/**
 * Turns Farming on or off (`enabled`; it needs Accounting), or sets or clears
 * the LINZ Basemaps key for aerial imagery (`imageryKey`), or sets or clears
 * the LINZ Data Service key for addresses and parcels (`linzDataKey`). Admins.
 */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  const settings = await withOrganisation(request, body.organisationId, "admin", async (tx) => {
    if ("linzDataKey" in body) await setLinzDataKey(tx, { linzDataKey: body.linzDataKey });
    const saved = "linzDataKey" in body ? await getFarmingSettings(tx) : "imageryKey" in body ? await setImageryKey(tx, { imageryKey: body.imageryKey }) : await setFarmingEnabled(tx, { enabled: body.enabled });
    return { ...saved, linzDataKey: await linzDataKeyState(tx) };
  });
  return json({ settings });
});
