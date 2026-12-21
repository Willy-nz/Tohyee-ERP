import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { aiEntries } from "@/lib/ledger/books-check-entries";

/** A page of the entries an AI posted, dated on or before `asAt` (BC1-BC3). Bookkeepers. */
export const GET = route(async (request) => {
  const params = searchParams(request);
  return json(
    await withOrganisation(request, params.get("organisationId"), "bookkeeper", (tx) =>
      aiEntries(tx, { asAt: params.get("asAt"), view: params.get("view") ?? undefined, page: params.get("page") ?? undefined }),
    ),
  );
});
