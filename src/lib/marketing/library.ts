import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { cleanTags, MAX_TAGS } from "@/lib/marketing/idea-rules";
import {
  ABOUT_LIMIT, AI_BATCH, ASK_FIRST_FOLDERS, findDoubles, FOLDER_LIMIT, isSuggested, LIBRARY_FOLDERS, LIBRARY_SHOWS, type LibraryChoice, type LibraryFilter, type LibraryItem, type LibraryPage, type LibraryUse, matchesLibrary, MOST_CHANGES, WHY_LIMIT, worthShowing,
} from "@/lib/marketing/library-rules";
import type { WorkFolder } from "@/lib/marketing/library-source";
import { type Post, savePost, setPostCover, setPostVideo } from "@/lib/marketing/posts";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { asRecord, optionalBoolean, optionalString, requireArray, requireOneOf } from "@/lib/validation";
import { parseWorkPhotoId, type WorkPhotoTarget } from "@/lib/work-photos/client";
import { wallClock } from "@/lib/work-photos/clock";
import { workPhotoTarget } from "@/lib/work-photos/link";
import type { WorkPhoto } from "@/lib/work-photos/types";

/*
 * The library (MKT46-MKT49): what was said about the photos and clips in the
 * linked BooBooHome's Work folder. The files, and the list of them, stay there.
 * A route reads what's here, asks BooBooHome outside the transaction, and
 * never takes a name, kind or day from the browser.
 */

type Row = Pick<LibraryItem, "folder" | "tags" | "about" | "choice" | "suggestedFolder" | "suggestedChoice" | "suggestedWhy" | "sameAs" | "version" | "name" | "kind"> & { id: string; takenOn: string | null };
const COLUMNS = `work_photo_id as id, name, kind, taken_on::text as "takenOn", folder, tags, about, choice, suggested_folder as "suggestedFolder", suggested_choice as "suggestedChoice", suggested_why as "suggestedWhy", same_as as "sameAs", version`;

export type LibrarySaid = { target: WorkPhotoTarget | null; rows: Row[]; uses: Map<string, LibraryUse[]> };

/** What's kept here, and the link to ask BooBooHome with. The link is for the server only. */
export async function readLibrary(tx: OrgTx): Promise<LibrarySaid> {
  await requireMarketing(tx);
  const target = await workPhotoTarget(tx);
  if (!target) return { target, rows: [], uses: new Map() };
  const rows = (await tx.query<Row>(`select ${COLUMNS} from marketing_library`)).rows;
  const used = await tx.query<LibraryUse & { file: string }>(
    `select u.file, p.id::text as "postId", p.title, p.status from marketing_posts p
     cross join lateral (select distinct file from unnest(array[p.video_id, p.cover_id]) as f(file) where file is not null) u order by p.id desc`,
  );
  const uses = new Map<string, LibraryUse[]>();
  for (const { file, ...use } of used.rows) uses.set(file, [...(uses.get(file) ?? []), use]);
  return { target, rows, uses };
}

/** BooBooHome's list with what's said here beside it, newest first. One said something about that's gone is missing, not an error (MKT49). */
export function joinLibrary(said: Pick<LibrarySaid, "rows" | "uses">, folder: Pick<WorkFolder, "items" | "complete">): LibraryItem[] {
  const rows = new Map(said.rows.map((row) => [row.id, row]));
  const join = (file: Pick<LibraryItem, "id" | "kind" | "name" | "takenAt" | "bytes" | "hasPicture" | "missing">): LibraryItem => {
    const row = rows.get(file.id);
    return {
      ...file,
      folder: row?.folder ?? null,
      tags: row?.tags ?? [],
      about: row?.about ?? "",
      choice: row?.choice ?? null,
      suggestedFolder: row?.suggestedFolder ?? null,
      suggestedChoice: row?.suggestedChoice ?? null,
      suggestedWhy: row?.suggestedWhy ?? "",
      sameAs: row?.sameAs ?? null,
      usedIn: said.uses.get(file.id) ?? [],
      version: row?.version ?? 0,
    };
  };
  const items = [...folder.items.values()].map((file) => join({ ...file, missing: false }));
  if (folder.complete) {
    for (const row of said.rows) {
      if (!folder.items.has(row.id)) items.push(join({ id: row.id, kind: row.kind, name: row.name, takenAt: `${row.takenOn ?? "1970-01-01"}T00:00:00.000Z`, bytes: 0, hasPicture: false, missing: true }));
    }
  }
  return items.filter(worthShowing).sort(newestFirst);
}
const place = (item: Pick<LibraryItem, "id" | "takenAt">) => `${item.takenAt}_${item.id}`;
const newestFirst = (one: LibraryItem, other: LibraryItem) => (place(one) < place(other) ? 1 : -1);

const CURSOR = /^[+-]?\d{4,6}-\d\d-\d\dT[\d:.]{12}Z_[0-9a-f-]{36}$/;

export function parseLibraryFilter(input: Record<string, unknown>): LibraryFilter {
  return {
    show: input.show == null || input.show === "" ? "all" : requireOneOf(input.show, "show", LIBRARY_SHOWS),
    folder: optionalBoolean(input.noFolder, "noFolder") ? "" : optionalString(input.folder, "The folder", { maxLength: FOLDER_LIMIT }),
    tag: optionalString(input.tag, "The tag", { maxLength: 100 }),
    kind: input.kind == null || input.kind === "" ? null : requireOneOf(input.kind, "kind", ["photo", "video"] as const),
    unused: optionalBoolean(input.unused, "unused") ?? false,
    words: (optionalString(input.q, "The search", { maxLength: 200 }) ?? "").split(/\s+/).filter(Boolean),
  };
}

/** A page of the library, and the counts beside its filters. */
export function libraryPage(items: LibraryItem[], folder: Pick<WorkFolder, "problem">, filter: LibraryFilter, cursor: unknown, limit: number): Extract<LibraryPage, { linked: true }> {
  if (cursor != null && cursor !== "" && !CURSOR.test(String(cursor))) throw new ValidationError("cursor: use the nextCursor from the last answer.");
  const inAnyFolder = items.filter((item) => matchesLibrary(item, { ...filter, folder: null }));
  const found = filter.folder === null ? inAnyFolder : inAnyFolder.filter((item) => matchesLibrary(item, filter));
  const rest = cursor ? found.filter((item) => place(item) < String(cursor)) : found;
  const shown = rest.slice(0, limit);
  const folders = new Map<string, { name: string; count: number }>(LIBRARY_FOLDERS.map((name) => [name.toLowerCase(), { name, count: 0 }]));
  // Every folder anything is in stays to choose from, with how many match.
  for (const { folder: name } of items) if (name && !folders.has(name.toLowerCase())) folders.set(name.toLowerCase(), { name, count: 0 });
  let loose = 0;
  for (const item of inAnyFolder) {
    if (item.folder) folders.get(item.folder.toLowerCase())!.count += 1;
    else loose += 1;
  }
  const count = (test: (item: LibraryItem) => boolean) => items.reduce((sum, item) => (test(item) ? sum + 1 : sum), 0);
  const waiting = (item: LibraryItem) => item.choice === null && !item.missing;
  return {
    linked: true,
    problem: folder.problem,
    items: shown,
    total: found.length,
    nextCursor: rest.length > limit ? place(shown[shown.length - 1]) : null,
    folders: [...folders.values(), { name: "", count: loose }],
    tags: [...new Map(items.flatMap((item) => item.tags).map((tag) => [tag.toLowerCase(), tag])).values()].sort((one, other) => one.localeCompare(other)),
    counts: {
      unsorted: count(waiting),
      suggested: count((item) => waiting(item) && isSuggested(item)),
      toSuggest: count((item) => waiting(item) && !isSuggested(item)),
      leftOut: count((item) => item.choice === "no"),
      missing: count((item) => item.missing),
      doubles: findDoubles(items).length,
    },
  };
}

const CHANGED = "Someone changed this since you opened it. It's shown as it is now.";

/** The link, and whether BooBooHome has to be asked about any of these: ones not said anything about yet. */
export async function readForChange(tx: OrgTx, ids: readonly unknown[]): Promise<{ target: WorkPhotoTarget | null; unknown: string[] }> {
  await requireMarketing(tx);
  const wanted = ids.map(parseWorkPhotoId);
  const known = new Set((await tx.query<{ id: string }>("select work_photo_id as id from marketing_library where work_photo_id = any($1)", [wanted])).rows.map((row) => row.id));
  return { target: await workPhotoTarget(tx), unknown: wanted.filter((id) => !known.has(id)) };
}

/** Folder names as they're already written, so "b roll" goes in "B roll". */
async function folderNames(tx: OrgTx): Promise<(input: unknown) => string | null> {
  const used = await tx.query<{ folder: string }>("select distinct folder from marketing_library where folder is not null order by folder desc");
  const names = new Map([...used.rows.map((row) => row.folder), ...LIBRARY_FOLDERS].map((name) => [name.toLowerCase(), name]));
  return (input) => {
    const name = cleanText(input, "The folder", FOLDER_LIMIT).replace(/\s+/g, " ");
    if (!name) return null;
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
    return names.get(name.toLowerCase())!;
  };
}
function cleanText(input: unknown, label: string, maxLength: number): string {
  const value = optionalString(input, label, { maxLength }) ?? "";
  // Neither can be stored: an empty byte, or half an emoji.
  if (value.includes("\u0000") || !value.isWellFormed()) throw new ValidationError(`${label} has a character that can't be saved.`);
  return value;
}

/** Each once, and held until this is saved; always in the same order, so two people can't block each other. */
async function holdRows(tx: OrgTx, ids: string[]): Promise<Map<string, Row>> {
  if (new Set(ids).size !== ids.length) throw new ValidationError("Each photo or clip can be in the list only once.");
  const rows = await tx.query<Row>(`select ${COLUMNS} from marketing_library where work_photo_id = any($1) order by work_photo_id for update`, [ids]);
  return new Map(rows.rows.map((row) => [row.id, row]));
}

type Said = Omit<Row, "id" | "version" | "name" | "kind" | "takenOn">;
const NOTHING: Said = { folder: null, tags: [], about: "", choice: null, suggestedFolder: null, suggestedChoice: null, suggestedWhy: "", sameAs: null };

async function writeRow(tx: OrgTx, id: string, now: Row | undefined, file: WorkPhoto | undefined, next: Said): Promise<number> {
  const values = [id, next.folder, next.tags, next.about, next.choice, next.suggestedFolder, next.suggestedChoice, next.suggestedWhy, next.sameAs, tx.actor.email];
  const saved = now
    ? await tx.query<{ version: number }>(
        `update marketing_library set folder = $2, tags = $3, about = $4, choice = $5, suggested_folder = $6, suggested_choice = $7, suggested_why = $8, same_as = $9, updated_by_email = $10, version = version + 1, updated_at = now()
         where work_photo_id = $1 returning version`,
        values,
      )
    : await tx.query<{ version: number }>(
        `insert into marketing_library (work_photo_id, folder, tags, about, choice, suggested_folder, suggested_choice, suggested_why, same_as, updated_by_email, name, kind, taken_on)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) on conflict (work_photo_id) do nothing returning version`,
        [...values, file!.name, file!.kind, wallClock(file!.takenAt).slice(0, 10)],
      );
  if (!saved.rows[0]) throw new ConflictError(CHANGED);
  return saved.rows[0].version;
}

export const parseChanges = (input: unknown): Array<Record<string, unknown>> => {
  const changes = requireArray(input, "changes", MOST_CHANGES).map((change) => asRecord(change, "Each change"));
  if (!changes.length) throw new ValidationError("Choose at least one.");
  return changes;
};

/**
 * A person's changes to one or several: all are saved or none (MKT46, MKT47).
 * Filing one that wasn't sorted, or was left out, keeps it. `found`: those not
 * here yet, as BooBooHome lists them.
 */
export async function changeLibrary(tx: OrgTx, changes: Array<Record<string, unknown>>, found: ReadonlyMap<string, WorkPhoto>): Promise<Array<{ id: string; version: number }>> {
  await requireMarketing(tx);
  const ids = changes.map((change) => parseWorkPhotoId(change.id));
  const rows = await holdRows(tx, ids);
  const folder = await folderNames(tx);
  const saved: Array<{ id: string; version: number }> = [];
  const log: Array<Record<string, unknown>> = [];
  for (const [at, change] of changes.entries()) {
    const now = rows.get(ids[at]);
    if (!now && !found.has(ids[at])) throw new NotFoundError("That isn't in BooBooHome's Work folder any more.");
    if (change.version !== undefined && change.version !== (now?.version ?? 0)) throw new ConflictError(CHANGED);
    const next: Said = { ...NOTHING, ...now };
    if (change.folder !== undefined) {
      next.folder = folder(change.folder);
      if (next.folder && change.choice === undefined) next.choice = "keep";
    }
    if (change.choice !== undefined) next.choice = change.choice === null ? null : requireOneOf<LibraryChoice>(change.choice, "choice", ["keep", "no"]);
    if (change.tags !== undefined) next.tags = cleanTags(change.tags);
    if (change.addTags !== undefined) {
      const more = cleanTags(change.addTags);
      if (new Set([...next.tags, ...more].map((tag) => tag.toLowerCase())).size > MAX_TAGS) throw new ValidationError(`There can be at most ${MAX_TAGS} tags on one.`);
      next.tags = cleanTags([...next.tags, ...more]);
    }
    if (change.about !== undefined) next.about = cleanText(change.about, "What it shows", ABOUT_LIMIT);
    saved.push({ id: ids[at], version: await writeRow(tx, ids[at], now, found.get(ids[at]), next) });
    log.push({ id: ids[at], folder: next.folder, choice: next.choice, tags: next.tags, about: next.about });
  }
  await writeAuditEvent(tx, { eventType: "marketing.library_changed", entityType: "marketing_library", entityId: ids.length === 1 ? ids[0] : `${ids.length} items`, details: { items: log } });
  return saved;
}

export const parseSuggestions = (input: unknown): Array<Record<string, unknown>> => {
  const list = requireArray(input, "items", AI_BATCH).map((item) => asRecord(item, "Each item"));
  if (!list.length) throw new ValidationError("items: give at least one.");
  return list;
};

/**
 * An AI's first guesses (MKT47). They only sit beside each one for a person to
 * agree with: its folder and whether it's kept aren't touched, and one a
 * person has sorted is passed over. Tags and what it shows are filled in only
 * where they're empty.
 */
export async function suggestLibrary(tx: OrgTx, items: Array<Record<string, unknown>>, found: ReadonlyMap<string, WorkPhoto>): Promise<Array<{ workPhotoId: string; saved: boolean; why?: string }>> {
  await requireMarketing(tx);
  const ids = items.map((item) => parseWorkPhotoId(item.workPhotoId));
  const rows = await holdRows(tx, ids);
  const folder = await folderNames(tx);
  const results: Array<{ workPhotoId: string; saved: boolean; why?: string }> = [];
  for (const [at, item] of items.entries()) {
    const id = ids[at];
    const now = rows.get(id);
    const suggestedChoice: LibraryChoice = requireOneOf(item.choice, "choice", ["keep", "leave_out"] as const) === "keep" ? "keep" : "no";
    const suggestedFolder = suggestedChoice === "keep" ? folder(item.folder) : null;
    const suggestedWhy = cleanText(item.why, "why", WHY_LIMIT);
    const about = cleanText(item.about, "about", ABOUT_LIMIT);
    const tags = cleanTags(item.tags);
    const sameAs = item.sameAs == null || item.sameAs === "" ? null : parseWorkPhotoId(item.sameAs);
    const refused = now?.choice ? "A person has already sorted it." : !found.has(id) ? "It isn't in the Work folder any more." : sameAs === id ? "sameAs can't be itself." : sameAs && !found.has(sameAs) ? "sameAs isn't in the Work folder." : null;
    if (refused) {
      results.push({ workPhotoId: id, saved: false, why: refused });
      continue;
    }
    const before: Said = { ...NOTHING, ...now };
    await writeRow(tx, id, now, found.get(id), { ...before, suggestedChoice, suggestedFolder, suggestedWhy, sameAs, about: before.about || about, tags: before.tags.length ? before.tags : tags });
    results.push({ workPhotoId: id, saved: true });
  }
  const saved = results.filter((result) => result.saved).map((result) => result.workPhotoId);
  if (saved.length) await writeAuditEvent(tx, { eventType: "marketing.library_suggested", entityType: "marketing_library", entityId: saved.length === 1 ? saved[0] : `${saved.length} items`, details: { items: saved } });
  return results;
}

/** "Use in a post" (MKT46): a reel with the clip, or a photo post with the picture. Only which one it is goes on the post. */
export async function postFromLibrary(tx: OrgTx, file: Pick<WorkPhoto, "id" | "kind" | "name">): Promise<Post> {
  await requireMarketing(tx);
  const said = (await tx.query<{ about: string; folder: string | null }>("select about, folder from marketing_library where work_photo_id = $1", [file.id])).rows[0];
  const about = said?.about ?? "";
  const customers = ASK_FIRST_FOLDERS.includes(said?.folder ?? "");
  const title = [...(about.split("\n")[0].trim() || file.name.replace(/\.[A-Za-z0-9]{1,5}$/, "").trim() || "New post")].slice(0, 50).join("").trim();
  const post = await savePost(tx, null, { type: file.kind === "video" ? "reel" : "photo", title, ...(customers ? { socialProof: true, note: "It's a customer's. Ask before sharing it." } : {}) });
  const use = { id: file.id, name: file.name };
  return file.kind === "video" ? setPostVideo(tx, post.id, post.version, use) : setPostCover(tx, post.id, post.version, use);
}
