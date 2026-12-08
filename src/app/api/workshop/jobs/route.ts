import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { addJob, listJobs } from "@/lib/workshop/jobs";
import { requireIdempotencyKey } from "@/lib/validation";

/** GET: workshop jobs with where each is at; `state` (open, done, cancelled, all), `search`, `includeRemoved` (WK10). */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const jobs = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => listJobs(tx, { state: query.get("state"), search: query.get("search"), includeRemoved: query.get("includeRemoved") }));
  return json({ jobs });
});

/** POST: adds a job by hand, for an order taken outside the shop (WK11). Bookkeepers and up. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const key = body.idempotencyKey === undefined || body.idempotencyKey === null || body.idempotencyKey === "" ? null : requireIdempotencyKey(body.idempotencyKey);
  const saved = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    addJob(tx, {
      kind: body.kind,
      description: body.description,
      contactId: body.contactId,
      invoiceId: body.invoiceId,
      quantity: body.quantity,
      metal: body.metal,
      plated: body.plated,
      kitJobId: body.kitJobId,
      promisedOn: body.promisedOn,
      note: body.note,
      purpose: body.purpose,
      source: "typed",
      operationKey: key ? `screen:${key}` : null,
    }),
  );
  return json(saved, { status: saved.created ? 201 : 200 });
});
