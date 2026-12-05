import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { undoJobStage } from "@/lib/workshop/jobs";

type Context = { params: Promise<{ jobId: string }> };

/** POST: undoes a recorded `stage` (WK8). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { jobId } = await context.params;
  const body = await readJson(request);
  const job = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => undoJobStage(tx, jobId, { stage: body.stage }));
  return json(job);
});
