import { json, MAX_FILE_JSON_BYTES, readJson, route, withOrganisation } from "@/lib/api/http";
import { importIdeas } from "@/lib/marketing/ideas";

/** POST: adds up to 500 of one `kind`, leaving out ones already here; with `check`, says what would happen and adds none (MKT26). */
export const POST = route(async (request) => {
  const body = await readJson(request, { maxBytes: MAX_FILE_JSON_BYTES });
  const { kind, ideas, check } = body;
  return json(await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => importIdeas(tx, { kind, ideas, check })));
});
