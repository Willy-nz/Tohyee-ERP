import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listBatches, sendBatch } from "@/lib/workshop/batches";
import { requireIdempotencyKey } from "@/lib/validation";

/** GET: casting and plating batches, the latest sent first; `kind`, `away=true` for ones still out, `includeRemoved` (WK14). */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const batches = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => listBatches(tx, { kind: query.get("kind"), away: query.get("away"), includeRemoved: query.get("includeRemoved") }));
  return json({ batches });
});

/** POST: sends pieces away together (`kind`, `jobIds`, `sentOn`, `contactId`, `note`) (WK14). Bookkeepers and up. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const key = body.idempotencyKey === undefined || body.idempotencyKey === null || body.idempotencyKey === "" ? null : requireIdempotencyKey(body.idempotencyKey);
  const saved = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    sendBatch(tx, { kind: body.kind, jobIds: body.jobIds, sentOn: body.sentOn, contactId: body.contactId, note: body.note, remakes: body.remakes, etaOn: body.etaOn, finish: body.finish, greeting: body.greeting, mixups: body.mixups, source: "typed", operationKey: key ? `screen:${key}` : null }),
  );
  return json(saved, { status: saved.created ? 201 : 200 });
});
