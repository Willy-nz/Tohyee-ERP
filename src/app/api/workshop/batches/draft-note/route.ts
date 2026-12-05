import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { draftBatchNote } from "@/lib/workshop/batches";

/** POST: the note to go with a batch of these jobs (`kind`, `jobIds`), and any that can't go yet; saves nothing (WK15). */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const draft = await withOrganisation(request, body.organisationId, "viewer", (tx) => draftBatchNote(tx, { kind: body.kind, jobIds: body.jobIds }));
  return json(draft);
});
