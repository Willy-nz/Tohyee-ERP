import { replaceTableSet, type TableCopy } from "@/lib/analytics/engine";
import { rebuildShapedTablesForTables } from "@/lib/analytics/shaped-tables";
import { type LoadRun, requireAnalytics, RUN_COLUMNS, type RunRow, toRun } from "@/lib/analytics/sources";
import { type Actor, type OrgTx, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { ConflictError, UnavailableError } from "@/lib/errors";
import { dec, divide, toFixedString } from "@/lib/money/decimal";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { listWorkPhotos, type WorkPhotoTarget } from "@/lib/work-photos/client";
import { wallClock } from "@/lib/work-photos/clock";
import { workPhotoTarget } from "@/lib/work-photos/link";
import { WORK_PHOTOS_FILE_NAME, WORK_PHOTOS_LOAD_TABLE_NAME, WORK_PHOTOS_SOURCE_NAME, WORK_PHOTOS_TABLE_PREFIX, WORK_PHOTOS_TABLES } from "@/lib/analytics/work-photos-tables";
import type { WorkPhoto } from "@/lib/work-photos/types";

/** The most one load reads; the newest are kept. */
export const MOST_WORK_PHOTOS = 20_000;

/** The Work folder's list as a table (WPH7). */
export function workPhotosTable(photos: readonly WorkPhoto[]): TableCopy {
  return {
    name: WORK_PHOTOS_TABLES[0].table,
    columns: [
      { name: "photo_id", type: "VARCHAR" },
      { name: "name", type: "VARCHAR" },
      { name: "kind", type: "VARCHAR" },
      { name: "taken_at", type: "TIMESTAMP" },
      { name: "taken_on", type: "DATE" },
      { name: "size_mb", type: "DECIMAL(18,2)" },
    ],
    rows: photos.map((photo) => {
      const taken = wallClock(photo.takenAt);
      return [photo.id, photo.name, photo.kind === "video" ? "Video" : "Photo", taken, taken.slice(0, 10), toFixedString(divide(dec(String(photo.bytes)), dec("1000000"), 2), 2)];
    }),
  };
}

async function readAll(target: WorkPhotoTarget): Promise<WorkPhoto[]> {
  const found = new Map<string, WorkPhoto>();
  let before: string | null = null;
  for (;;) {
    const page = await listWorkPhotos(target, before);
    // The photos' drive is away or being moved: keep the last good copy.
    if (page.problem) throw new UnavailableError(page.problem);
    for (const photo of page.items) if (found.size < MOST_WORK_PHOTOS) found.set(photo.id, photo);
    if (!page.more || page.more === before || found.size >= MOST_WORK_PHOTOS) return [...found.values()];
    before = page.more;
  }
}

/** Whether there's a BooBooHome linked to load from. */
export async function workPhotosLoadNightly(tx: OrgTx): Promise<boolean> {
  return ((await tx.query("select 1 from work_photo_link")).rowCount ?? 0) > 0;
}

export async function lastWorkPhotosRun(tx: OrgTx): Promise<LoadRun | null> {
  const result = await tx.query<RunRow>(
    `select ${RUN_COLUMNS} from analytics_load_runs where source_id is null and table_name = $1 order by started_at desc, id desc limit 1`,
    [WORK_PHOTOS_LOAD_TABLE_NAME],
  );
  return result.rows[0] ? toRun(result.rows[0]) : null;
}

/** Reads the list from BooBooHome and swaps it in, nightly or on "Refresh now" (WPH7). A failed load leaves the last copy. */
export async function refreshWorkPhotos(organisation: OrganisationRecord, actor: Actor, trigger: "schedule" | "manual"): Promise<LoadRun> {
  const { runId, target } = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireAnalytics(tx);
    const target = await workPhotoTarget(tx);
    if (!target) throw new ConflictError("BooBooHome isn't linked. An admin can link it in Analytics › Data sources.");
    const busy = await tx.query("select 1 from analytics_load_runs where source_id is null and table_name = $1 and status = 'running' and started_at > now() - interval '1 hour'", [WORK_PHOTOS_LOAD_TABLE_NAME]);
    if (busy.rows.length > 0) throw new ConflictError("The work photos are already being loaded.");
    const run = await tx.query<{ id: string }>(
      `insert into analytics_load_runs (source_id, source_name, table_name, file_name, trigger, requested_by_email)
       values (null, $1, $2, $3, $4, $5) returning id::text`,
      [WORK_PHOTOS_SOURCE_NAME, WORK_PHOTOS_LOAD_TABLE_NAME, WORK_PHOTOS_FILE_NAME, trigger, trigger === "manual" ? actor.email : null],
    );
    return { runId: run.rows[0].id, target };
  });
  const started = performance.now();
  let rows: number | null = null;
  let error: string | null = null;
  try {
    const table = workPhotosTable(await readAll(target));
    // Unlinked while it was reading: nothing is put back.
    if (!(await withOrganisationTransaction(organisation, actor, (tx) => workPhotosLoadNightly(tx), { readOnly: true }))) throw new ConflictError("BooBooHome was unlinked.");
    rows = await replaceTableSet(organisation.id, WORK_PHOTOS_TABLE_PREFIX, [table], "The work photos couldn't be loaded");
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught);
  }
  const run = await withOrganisationTransaction(organisation, actor, async (tx) => {
    const result = await tx.query<RunRow>(
      `update analytics_load_runs set status = $2, finished_at = now(), rows_loaded = $3, milliseconds = $4, error = $5 where id = $1 returning ${RUN_COLUMNS}`,
      [runId, error ? "failed" : "ok", rows === null ? null : String(rows), Math.round(performance.now() - started), error],
    );
    return toRun(result.rows[0]);
  });
  if (run.status === "ok") {
    try {
      await rebuildShapedTablesForTables(organisation, actor, WORK_PHOTOS_TABLES.map((table) => table.table), trigger);
    } catch (caught) {
      console.warn("[tohyee] Shaped tables after loading the work photos:", caught instanceof Error ? caught.message : caught);
    }
  }
  return run;
}

/** Takes the list out of Analytics when BooBooHome is unlinked (WPH6). */
export async function dropWorkPhotosTable(organisationId: string): Promise<void> {
  await replaceTableSet(organisationId, WORK_PHOTOS_TABLE_PREFIX, [], "The work photos couldn't be taken out");
}
