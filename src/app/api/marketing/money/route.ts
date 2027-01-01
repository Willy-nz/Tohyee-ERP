import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { readMoney, saveSalesGoal } from "@/lib/marketing/money";

/** GET: sales over 6 months and this month's money, from the books (MKT33): the role the profit and loss report asks for. */
export const GET = route(async (request) => json({ money: await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => readMoney(tx)) }));

/** PATCH: what a month's sales should come to (`salesAMonth`). */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  const money = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    await saveSalesGoal(tx, body.salesAMonth);
    return readMoney(tx);
  });
  return json({ money });
});
