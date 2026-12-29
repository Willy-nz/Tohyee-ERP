import { route, searchParams, withOrganisation } from "@/lib/api/http";
import { ConflictError, ValidationError } from "@/lib/errors";
import { isWorkPhotoSize, parseWorkPhotoId, workPhotoFile } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";

/** GET ?organisationId&size=small|large|original&download=1: one picture or video, passed through and not kept (WPH3, WPH4). */
export const GET = route<{ params: Promise<{ fileId: string }> }>(async (request, context) => {
  const id = parseWorkPhotoId((await context.params).fileId);
  const params = searchParams(request);
  const size = params.get("size");
  if (!isWorkPhotoSize(size)) throw new ValidationError("size must be small, large or original.");
  const target = await withOrganisation(request, params.get("organisationId"), "viewer", (tx) => workPhotoTarget(tx));
  if (!target) throw new ConflictError("BooBooHome isn't linked.");
  return workPhotoFile(target, id, size, { range: request.headers.get("range"), download: params.get("download") === "1", signal: request.signal });
});
