import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listWorkPhotos } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";
import type { WorkPhotoPage } from "@/lib/work-photos/types";

/** GET ?organisationId&before: a page of the linked BooBooHome's Work folder (WPH2). Never its key or address. */
export const GET = route(async (request) => {
  const params = searchParams(request);
  const target = await withOrganisation(request, params.get("organisationId"), "viewer", (tx) => workPhotoTarget(tx));
  const page: WorkPhotoPage = target ? { linked: true, ...(await listWorkPhotos(target, params.get("before"))) } : { linked: false };
  return json(page);
});
