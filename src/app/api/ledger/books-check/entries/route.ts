import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { entriesToCheck } from "@/lib/books-check/books-check-entries";

/** A page of the transactions or journals to check (`set`), dated on or before `asAt` (BC1-BC3, BC10). Bookkeepers. */
export const GET = route(async (request) => {
  const params = searchParams(request);
  return json(
    await withOrganisation(request, params.get("organisationId"), "bookkeeper", (tx) =>
      entriesToCheck(tx, { asAt: params.get("asAt"), set: params.get("set") ?? undefined, view: params.get("view") ?? undefined, page: params.get("page") ?? undefined }),
    ),
  );
});
