import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { readUploadForm, requireFormFile } from "@/lib/api/upload";
import { changeAdVideo, readAdVideo } from "@/lib/marketing/videos";
import { videoResponse } from "@/lib/marketing/video-rules";
type Context = { params: Promise<{ adId: string }> };
export const GET = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const query = searchParams(request);
  const content = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => readAdVideo(tx, adId));
  return videoResponse(content, request.headers.get("range"), query.get("download") === "1");
});
export const POST = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const form = await readUploadForm(request);
  const file = await requireFormFile(form);
  const ad = await withOrganisation(request, form.get("organisationId"), "bookkeeper", (tx) => changeAdVideo(tx, adId, form.get("version"), file));
  return json({ ad }, { status: 201 });
});
export const DELETE = route<Context>(async (request, context) => {
  const { adId } = await context.params;
  const query = searchParams(request);
  const ad = await withOrganisation(request, query.get("organisationId"), "bookkeeper", (tx) => changeAdVideo(tx, adId, query.get("version"), null));
  return json({ ad });
});
