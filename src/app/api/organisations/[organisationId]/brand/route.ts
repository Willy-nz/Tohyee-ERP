import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { readBrand, saveBrand } from "@/lib/organisations/brand";

type Context = { params: Promise<{ organisationId: string }> };

// Members with CRM-only or shared-report access receive just the colour.
export const GET = route<Context>(async (request, context) => {
  const { organisationId } = await context.params;
  return json(await withOrganisation(request, organisationId, "sales_rep", readBrand));
});

export const PUT = route<Context>(async (request, context) => {
  const { organisationId } = await context.params;
  const body = await readJson(request);
  return json(await withOrganisation(request, organisationId, "admin", (tx) => saveBrand(tx, body.colour)));
});
