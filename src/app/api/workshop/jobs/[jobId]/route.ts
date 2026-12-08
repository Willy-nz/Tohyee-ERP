import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getJob, updateJob } from "@/lib/workshop/jobs";

type Context = { params: Promise<{ jobId: string }> };

/** GET: one workshop job with what's been recorded on it and the batches it's been in (WK10). */
export const GET = route<Context>(async (request, context) => {
  const { jobId } = await context.params;
  const job = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getJob(tx, jobId));
  return json(job);
});

/** PATCH: changes a job's metal, plating, kit, promised day or note; only what's given changes (WK12). Bookkeepers and up. */
export const PATCH = route<Context>(async (request, context) => {
  const { jobId } = await context.params;
  const body = await readJson(request);
  const job = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => updateJob(tx, jobId, { metal: body.metal, plated: body.plated, kitJobId: body.kitJobId, promisedOn: body.promisedOn, note: body.note, rush: body.rush, purpose: body.purpose, sides: body.sides, features: body.features, finishNote: body.finishNote, stones: body.stones, stamps: body.stamps, engravings: body.engravings, notePhotoId: body.notePhotoId }));
  return json(job);
});
