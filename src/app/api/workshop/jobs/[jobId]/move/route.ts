import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { moveJob } from "@/lib/workshop/board";

type Context = { params: Promise<{ jobId: string }> };

/** POST: moves a job to a stage, as dragging its card does (WKB2-WKB5). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { jobId } = await context.params;
  const body = await readJson(request);
  const job = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => moveJob(tx, jobId, { stage: body.stage, source: "typed" }));
  return json({ job });
});
