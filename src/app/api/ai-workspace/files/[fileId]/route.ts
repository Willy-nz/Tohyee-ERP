import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { aiFileImage, archiveAiFile } from "@/lib/ai-workspace/files";

type Context = { params: Promise<{ fileId: string }> };

/** Archives a file so the AI no longer sees it. Bookkeepers. */
export const DELETE = route<Context>(async (request, context) => {
  const { fileId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => archiveAiFile(tx, fileId));
  return json({ archived: true });
});


/** Preview an active picture before deciding which job it belongs on. */
export const GET = route<Context>(async (request, context) => {
  const { fileId } = await context.params;
  const photo = await withOrganisation(request, searchParams(request).get("organisationId"), "bookkeeper", (tx) => aiFileImage(tx, fileId));
  return new Response(new Uint8Array(photo.content), {
    headers: {
      "Content-Type": photo.content[0] === 137 ? "image/png" : "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
