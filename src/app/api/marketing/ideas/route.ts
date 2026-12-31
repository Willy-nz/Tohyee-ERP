import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { addIdea, listIdeas } from "@/lib/marketing/ideas";

/** GET: one `kind` of idea, newest first, a page at a time; `q`, `category` (or `noCategory`), `tag` and `unused` narrow it (MKT25). */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const filter = Object.fromEntries(["kind", "q", "category", "noCategory", "tag", "unused", "cursor"].map((name) => [name, query.get(name)]));
  return json(await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => listIdeas(tx, { ...filter, kind: filter.kind })));
});

/** POST: adds one: `kind`, `body` and any of its other fields. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const idea = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => addIdea(tx, body));
  return json({ idea }, { status: 201 });
});
