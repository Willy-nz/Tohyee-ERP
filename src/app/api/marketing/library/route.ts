import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { ConflictError } from "@/lib/errors";
import { changeLibrary, joinLibrary, libraryPage, parseChanges, parseLibraryFilter, readForChange, readLibrary } from "@/lib/marketing/library";
import type { LibraryPage } from "@/lib/marketing/library-rules";
import { findInWork, workFolder } from "@/lib/marketing/library-source";

const MOST = 600;

/** GET: a page of BooBooHome's Work folder with what was said about each, newest first; `show`, `folder` (or `noFolder`), `tag`, `kind`, `unused` and `q` narrow it (MKT46). Never the link's key or address. */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const filter = parseLibraryFilter(Object.fromEntries(["show", "folder", "noFolder", "tag", "kind", "unused", "q"].map((name) => [name, query.get(name)])));
  const { target, ...said } = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => readLibrary(tx));
  let page: LibraryPage = { linked: false };
  if (target) {
    const folder = await workFolder(target);
    const limit = Math.min(MOST, Math.max(1, Math.trunc(Number(query.get("limit"))) || 60));
    page = libraryPage(joinLibrary(said, folder), folder, filter, query.get("cursor"), limit);
  }
  return json(page);
});

/** POST { organisationId, changes: [{ id, version?, folder?, choice?, tags?, addTags?, about? }] }: files, keeps, leaves out or describes up to 200, all or none. Nothing in BooBooHome changes. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const changes = parseChanges(body.changes);
  const { target, unknown } = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => readForChange(tx, changes.map((change) => change.id)));
  if (!target) throw new ConflictError("BooBooHome isn't linked.");
  const found = unknown.length ? await findInWork(target, unknown) : new Map<string, never>();
  return json({ saved: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => changeLibrary(tx, changes, found)) });
});
