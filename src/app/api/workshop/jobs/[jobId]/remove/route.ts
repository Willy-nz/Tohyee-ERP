import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { removeJob } from "@/lib/workshop/jobs";

type Context = { params: Promise<{ jobId: string }> };

/** POST: removes a job, keeping it marked removed with the `reason` (WK13). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { jobId } = await context.params;
  const body = await readJson(request);
  const job = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => removeJob(tx, jobId, { reason: body.reason }));
  return json(job);
});
