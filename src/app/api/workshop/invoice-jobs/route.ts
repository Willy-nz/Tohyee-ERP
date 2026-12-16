import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { invoiceJobs } from "@/lib/workshop/invoice-jobs";

/** GET: the workshop jobs on an invoice, against its lines, with the stage each has reached (WKI1-WKI2). `jobs` is null while Workshop is off. */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const jobs = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => invoiceJobs(tx, query.get("invoiceId")));
  return json({ jobs });
});
