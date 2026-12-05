import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { requireIdempotencyKey } from "@/lib/validation";
import { costingAccounts, listCostLines, listCostSplits, splitBillLine, workInProgress } from "@/lib/workshop/costs";

/** GET: work in progress as at a day (`asAt`), the bill lines not on a job yet, and the ones that are (WKC5, WKC11). Empty while costing isn't set up. */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const costs = await withOrganisation(request, query.get("organisationId"), "viewer", async (tx) => {
    if (!(await costingAccounts(tx))) return { setUp: false as const };
    return { setUp: true as const, workInProgress: await workInProgress(tx, { asAt: query.get("asAt") }), lines: await listCostLines(tx), splits: await listCostSplits(tx) };
  });
  return json(costs);
});

/** POST: puts a bill line's cost on a batch's pieces or on one job (WKC2-WKC5). Bookkeepers and up. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const key = body.idempotencyKey === undefined || body.idempotencyKey === null || body.idempotencyKey === "" ? null : requireIdempotencyKey(body.idempotencyKey);
  const saved = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    splitBillLine(tx, { billLineId: body.billLineId, method: body.method, batchId: body.batchId, jobId: body.jobId, metal: body.metal, source: "typed", operationKey: key ? `screen:${key}` : null }),
  );
  return json(saved, { status: saved.created ? 201 : 200 });
});
