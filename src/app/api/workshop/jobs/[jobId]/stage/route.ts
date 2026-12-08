import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { recordJobStage } from "@/lib/workshop/jobs";

type Context = { params: Promise<{ jobId: string }> };

/** POST: records a stage a person knows about (`stage`, on a day, with a note): the impression arriving, the piece polished, or something sent the shop hasn't marked (WK6-WK8). Bookkeepers and up. */
export const POST = route<Context>(async (request, context) => {
  const { jobId } = await context.params;
  const body = await readJson(request);
  const job = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => recordJobStage(tx, jobId, { stage: body.stage, on: body.on, dateUnknown: body.dateUnknown, note: body.note, source: "typed" }));
  return json(job);
});
