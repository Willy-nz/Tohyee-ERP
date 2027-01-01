import { createHash } from "node:crypto";
import { NotFoundError } from "@/lib/errors";
import { listWorkPhotos, parseWorkPhotoId, type WorkPhotoTarget } from "@/lib/work-photos/client";
import type { WorkPhoto } from "@/lib/work-photos/types";

/*
 * The whole list of what's in the linked BooBooHome's Work folder (MKT46), so
 * the library can search, count and page it. Only the list (names, days and
 * sizes) is held, in memory, for a minute; never a picture or the key. Ask
 * outside any transaction, with the link of an organisation the person is in.
 */

export type WorkFolder = {
  items: ReadonlyMap<string, WorkPhoto>;
  /** False when some couldn't be listed: nothing is then called missing. */
  complete: boolean;
  problem: string | null;
  readAt: number;
};

const MOST_ITEMS = 20_000;
const MOST_PAGES = 1000;
/** Past this, what has been read so far is shown. */
const MOST_MS = 30_000;
const KEEP_MS = 60_000;
/** One just put in Work is looked for again, but not over and over. */
const AGAIN_MS = 3000;
const MOST_HELD = 20;
const held = new Map<string, { at: number; folder: Promise<WorkFolder> }>();

async function readFolder(target: WorkPhotoTarget): Promise<WorkFolder> {
  const items = new Map<string, WorkPhoto>();
  let before: string | null = null;
  const started = Date.now();
  for (let pages = 1; ; pages += 1) {
    const page = await listWorkPhotos(target, before);
    for (const item of page.items) items.set(item.id, { ...item, name: item.name.replaceAll("\u0000", "").toWellFormed().trim() || "Work photo" });
    if (page.problem || !page.more) return { items, complete: !page.problem, problem: page.problem, readAt: Date.now() };
    if (page.more === before || items.size >= MOST_ITEMS || pages >= MOST_PAGES || Date.now() - started >= MOST_MS) return { items, complete: false, problem: null, readAt: Date.now() };
    before = page.more;
  }
}

/** What's in Work, read at most `olderThan` milliseconds ago. */
export function workFolder(target: WorkPhotoTarget, olderThan = KEEP_MS): Promise<WorkFolder> {
  const key = createHash("sha256").update(`${target.address} ${target.key}`).digest("hex");
  const now = Date.now();
  const found = held.get(key);
  if (found && now - found.at < olderThan) return found.folder;
  for (const [other, { at }] of held) if (now - at >= KEEP_MS || held.size >= MOST_HELD) held.delete(other);
  const entry = { at: now, folder: readFolder(target) };
  held.set(key, entry);
  // A failure isn't kept: the next one asks again.
  entry.folder.catch(() => {
    if (held.get(key) === entry) held.delete(key);
  });
  return entry.folder;
}

/** Those of these that are in Work now; asks again when one isn't in the list held. */
export async function findInWork(target: WorkPhotoTarget, ids: readonly unknown[]): Promise<Map<string, WorkPhoto>> {
  const wanted = ids.map(parseWorkPhotoId);
  let folder = await workFolder(target);
  if (wanted.some((id) => !folder.items.has(id))) folder = await workFolder(target, AGAIN_MS);
  return new Map(wanted.flatMap((id) => (folder.items.has(id) ? [[id, folder.items.get(id)!] as const] : [])));
}

/** One that has to be in Work, for using in a post. */
export async function oneInWork(target: WorkPhotoTarget, id: unknown): Promise<WorkPhoto> {
  const found = [...(await findInWork(target, [id])).values()][0];
  if (!found) throw new NotFoundError("That isn't in BooBooHome's Work folder any more.");
  return found;
}
