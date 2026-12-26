import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { removeDividend } from "@/lib/tax/income/dividends";

type Context = { params: Promise<{ dividendId: string }> };

/** DELETE: takes a dividend off the list (owners and admins; ITX83). */
export const DELETE = route<Context>(async (request, context) => {
  const { dividendId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "admin", (tx) => removeDividend(tx, dividendId));
  return json({ removed: true });
});
