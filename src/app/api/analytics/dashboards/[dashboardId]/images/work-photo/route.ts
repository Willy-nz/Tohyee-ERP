import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { getDashboard } from "@/lib/analytics/dashboards";
import { addDashboardImage } from "@/lib/analytics/images";
import { requireAnalytics } from "@/lib/analytics/sources";
import { ConflictError } from "@/lib/errors";
import { workPhotoPicture } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";

type Context = { params: Promise<{ dashboardId: string }> };

/** POST { organisationId, photoId }: keeps a copy of a work photo as one of the report's images (WPH8), for the people who can change reports. */
export const POST = route<Context>(async (request, context) => {
  const { dashboardId } = await context.params;
  const body = await readJson(request);
  const target = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => {
    await requireAnalytics(tx);
    await getDashboard(tx, dashboardId);
    return workPhotoTarget(tx);
  });
  if (!target) throw new ConflictError("No work photos are linked.");
  const picture = await workPhotoPicture(target, body.photoId);
  const image = await withOrganisation(request, body.organisationId, "bookkeeper", async (tx) => addDashboardImage(tx, (await getDashboard(tx, dashboardId)).id, picture));
  return json({ image }, { status: 201 });
});
