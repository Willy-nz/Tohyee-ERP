import { json, readJson, route, searchParams, withFarmWork, withOrganisation } from "@/lib/api/http";
import { listHerdTests, recordHerdTest } from "@/lib/farming/herd-tests";
import { requireIdempotencyKey } from "@/lib/validation";

type Context = { params: Promise<{ farmId: string }> };

/** GET: the farm's herd tests with averages, newest first; `includeRemoved=true` adds removed ones (HT3). */
export const GET = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const query = searchParams(request);
  const tests = await withFarmWork(request, query.get("organisationId"), "read", (tx) => listHerdTests(tx, { farmId, includeRemoved: query.get("includeRemoved") }));
  return json({ tests });
});

/** POST: saves a herd test (`testedOn`, `tester`, `note`, `results`), bookkeepers and up (HT1, HT2). */
export const POST = route<Context>(async (request, context) => {
  const { farmId } = await context.params;
  const body = await readJson(request);
  const key = body.idempotencyKey === undefined || body.idempotencyKey === null || body.idempotencyKey === "" ? null : requireIdempotencyKey(body.idempotencyKey);
  const saved = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) =>
    recordHerdTest(tx, { farmId, testedOn: body.testedOn, tester: body.tester, note: body.note, results: body.results, source: body.source === "import" ? "import" : "typed", operationKey: key ? `screen:${key}` : null }),
  );
  return json(saved, { status: saved.created ? 201 : 200 });
});
