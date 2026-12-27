import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { matchesToCheck } from "@/lib/books-check/books-check-matches";

/** A page of the bank lines an AI matched, dated on or before `asAt` (BC11). Bookkeepers. */
export const GET = route(async (request) => {
  const params = searchParams(request);
  return json(
    await withOrganisation(request, params.get("organisationId"), "bookkeeper", (tx) =>
      matchesToCheck(tx, { asAt: params.get("asAt"), view: params.get("view") ?? undefined, page: params.get("page") ?? undefined }),
    ),
  );
});
