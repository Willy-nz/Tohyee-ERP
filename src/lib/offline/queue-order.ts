import type { QueueItem, QueueRef } from "./queue";

/*
 * What the device's queue sends next, and when an item that keeps failing
 * is put to a person (queue.ts does the sending). Pure: no storage.
 *
 * One item Tohyee can't save mustn't hold up the rest, so:
 * - Small records go before photos and tracks, and ones that have failed go
 *   after ones that haven't.
 * - Order is kept where it matters. Records about the same mob, paddock,
 *   run and so on go in the order they were made: while an earlier one is
 *   failing, later ones about the same thing wait for it.
 * - An item that has failed several times needs attention. Tohyee may have
 *   saved it (a lost answer looks the same), so it's never dropped: it's
 *   tried again every hour with its same operation id until it goes or a
 *   person lets it go.
 */

/** Failures before an item is put to a person. */
export const FAILURES_BEFORE_ATTENTION = 5;
/** With nothing else getting through either, it may be Tohyee that's down: wait this long since the first failure as well. */
export const FAILING_MINUTES_BEFORE_ATTENTION = 30;
/** An item that needs attention after failures is tried again this often. */
export const RETRY_STUCK_MINUTES = 60;
/** This many failures in a row with nothing getting through: stop until the next run. */
export const FAILURES_IN_A_ROW = 3;
/** Two in a row with no answer at all: the connection's gone. */
export const NO_ANSWERS_IN_A_ROW = 2;

export function hasFiles(item: QueueItem): boolean {
  return (item.request.files?.length ?? 0) > 0;
}

/** Why an item can't be sent yet: an earlier item it uses isn't synced. Null when it can go. */
export function blockedBy(item: QueueItem, all: readonly QueueItem[]): QueueItem | "missing" | null {
  for (const ref of item.request.refs ?? []) {
    const source = all.find((entry) => entry.operationId === ref.from);
    if (!source) return "missing";
    if (source.status !== "synced") return source;
  }
  return null;
}

/** The things whose records only make sense in the order they were made (a move, then a death; a grazing in, then out). */
const ORDERED = new Set(["mob", "paddock", "animal", "grazing", "task", "equipment", "record", "operation"]);
/** Addresses whose id is a record's own ("/safety/actions/<id>", "/safety/visits/<id>"). */
const RECORD_PATHS = new Set(["action", "visit"]);

/**
 * The records an item is about: ids in its address ("/mobs/12/actions" is
 * mob 12), in its body ("toPaddockId" is a paddock) and results it waits
 * for. Not its farm or the product or checklist used: those don't make
 * records wait for each other.
 */
export function recordsOf(item: QueueItem): Set<string> {
  const records = new Set<string>();
  const parts = item.request.path.split(/[/?#]/);
  parts.forEach((part, index) => {
    const before = parts[index - 1]?.replace(/s$/, "").toLowerCase() ?? "";
    const what = RECORD_PATHS.has(before) ? "record" : before;
    if (ORDERED.has(what) && /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27})$/i.test(part)) records.add(`${what}:${part}`);
  });
  for (const [field, value] of Object.entries(item.request.body)) {
    const what = /([A-Z]?[a-z]+)Ids?$/.exec(field)?.[1].toLowerCase();
    if (!what || !ORDERED.has(what) || field === "operationId") continue;
    for (const id of Array.isArray(value) ? value : [value]) if (typeof id === "string" || typeof id === "number") records.add(`${what}:${id}`);
  }
  for (const ref of item.request.refs ?? []) records.add(`operation:${ref.from}`);
  return records;
}

/** Items that wait because an earlier record about the same thing is failing. */
export function heldBehindFailing(all: readonly QueueItem[]): Set<string> {
  const failing = new Set<string>();
  const held = new Set<string>();
  // `all` is in the order things were made. Photos and tracks are records of their own: nothing waits for one except by its result.
  for (const item of all) {
    if (hasFiles(item) || !(item.status === "waiting" || (item.status === "attention" && item.stuck))) continue;
    const records = recordsOf(item);
    const behind = [...records].some((record) => failing.has(record));
    if (behind) held.add(item.operationId);
    if (behind || item.failures) for (const record of records) failing.add(record);
  }
  return held;
}

/** The next item to send, or undefined. `tried` are those already sent in this run. */
export function nextToSend(all: readonly QueueItem[], tried: ReadonlySet<string>, now: string): QueueItem | undefined {
  const held = heldBehindFailing(all);
  const due = (item: QueueItem) => item.status === "waiting" || (item.status === "attention" && item.stuck === true && Date.parse(now) - Date.parse(item.lastFailedAt ?? item.updatedAt) >= RETRY_STUCK_MINUTES * 60_000);
  return all
    .filter((item) => due(item) && !tried.has(item.operationId) && !held.has(item.operationId) && blockedBy(item, all) === null)
    .reduce<QueueItem | undefined>((best, item) => (!best || rank(item) < rank(best) ? item : best), undefined);
}

/** Fewest failures first, small records before files; ties keep the order they were made in. */
function rank(item: QueueItem): number {
  return Math.min(item.failures ?? 0, 1_000_000) * 2 + (hasFiles(item) ? 1 : 0);
}

/** Whether a failing item is put to a person now. `othersWent`: Tohyee took or refused something else in the same run, so it's this item. */
export function needsAttention(item: QueueItem, othersWent: boolean, now: string): boolean {
  if ((item.failures ?? 0) < FAILURES_BEFORE_ATTENTION) return false;
  return othersWent || Date.parse(now) - Date.parse(item.firstFailedAt ?? now) >= FAILING_MINUTES_BEFORE_ATTENTION * 60_000;
}

/** How long a send may take: 30 seconds, and more for a photo on a slow line, up to five minutes. */
export function sendTimeoutMs(bodyLength: number): number {
  return Math.min(300_000, 30_000 + Math.round(bodyLength / 5));
}

/**
 * A record without the file someone let go of: its place in the list of
 * files is taken out, and the others move up. Null when the record can't go
 * without it (it isn't in a list of files).
 */
export function withoutLetGo(item: QueueItem, letGo: string): QueueItem | null {
  let refs = item.request.refs ?? [];
  let body = item.request.body;
  for (let gone = refs.find((ref) => ref.from === letGo); gone; gone = refs.find((ref) => ref.from === letGo)) {
    const [list, index, id, ...more] = gone.path;
    const files = body[list];
    if (id !== "id" || more.length || !/^\d+$/.test(index ?? "") || !Array.isArray(files)) return null;
    const at = Number(index);
    body = { ...body, [list]: files.filter((_, place) => place !== at) };
    refs = refs.flatMap((ref): QueueRef[] => {
      if (ref === gone) return [];
      return ref.path[0] === list && Number(ref.path[1]) > at ? [{ ...ref, path: [list, String(Number(ref.path[1]) - 1), ...ref.path.slice(2)] }] : [ref];
    });
  }
  return { ...item, request: { ...item.request, body, refs } };
}
