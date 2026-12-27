/*
 * What someone was typing in a form, kept on this device until it's saved:
 * a new invoice survives the Back button, a reload or a phone that shut the
 * browser. Kept in the offline database's `meta` store under the server,
 * account and organisation (the queue's scope), so it's only ever given back
 * to the same person in the same organisation. Signing out, or someone else
 * signing in on this device, deletes them (src/lib/offline/device.ts), and
 * nothing is kept for an account that isn't the one signed in here, so a form
 * still open in another tab can't put one back.
 *
 * These are never sent by themselves, unlike the queue. Browser-safe; tests
 * use fake-indexeddb.
 */

import { openOfflineDb } from "./idb";
import { type QueueScope, scopeKey } from "./queue";

const PREFIX = "formDraft|";
/** Changed when a form's fields change shape in a way old drafts don't fit. */
const VERSION = 1;
export const FORM_DRAFT_DAYS = 30;

export type FormDraftId = {
  scope: QueueScope;
  /** The form, e.g. "invoice". */
  form: string;
  /** The record being edited, or "new". */
  record: string;
};

type StoredDraft = { key: string; version: number; base: string; savedAt: string; value: unknown };

export function formDraftKey(id: FormDraftId): string {
  return `${PREFIX}${scopeKey(id.scope)}|${encodeURIComponent(id.form)}|${encodeURIComponent(id.record)}`;
}

function fits(stored: StoredDraft, base: string, now: Date): boolean {
  const age = now.getTime() - Date.parse(stored.savedAt);
  return stored.version === VERSION && stored.base === base && age < FORM_DRAFT_DAYS * 86_400_000;
}

/**
 * The draft for a form, or null. `base` is the saved version being edited (its
 * last change): a draft made from an older version would undo what's been
 * saved since, so it isn't given back.
 */
export async function readFormDraft<T>(id: FormDraftId, base: string, options: { now?: Date; factory?: IDBFactory | null } = {}): Promise<T | null> {
  try {
    const db = await openOfflineDb(options.factory === undefined ? undefined : options.factory);
    const stored = await db.get<StoredDraft>("meta", formDraftKey(id));
    return stored && fits(stored, base, options.now ?? new Date()) ? (stored.value as T) : null;
  } catch {
    return null;
  }
}

/**
 * Keeps a draft. False when it wasn't kept (storage full or blocked, or this
 * account has signed out here), so the screen never says it's kept when it isn't.
 */
export async function keepFormDraft(id: FormDraftId, base: string, value: unknown, options: { now?: Date; factory?: IDBFactory | null } = {}): Promise<boolean> {
  try {
    const db = await openOfflineDb(options.factory === undefined ? undefined : options.factory);
    const record: StoredDraft = { key: formDraftKey(id), version: VERSION, base, savedAt: (options.now ?? new Date()).toISOString(), value };
    let kept = false;
    await db.write(["meta"], (tx) => {
      const meta = tx.objectStore("meta");
      const signedIn = meta.get("account");
      signedIn.onsuccess = () => {
        const account = signedIn.result as { server?: string; userId?: string } | undefined;
        if (account?.server !== id.scope.server || account?.userId !== id.scope.userId) return;
        meta.put(record);
        kept = true;
      };
    });
    return kept;
  } catch {
    return false;
  }
}

export async function dropFormDraft(id: FormDraftId, factory?: IDBFactory | null): Promise<void> {
  try {
    const db = await openOfflineDb(factory === undefined ? undefined : factory);
    await db.write(["meta"], (tx) => tx.objectStore("meta").delete(formDraftKey(id)));
  } catch {
    // Nothing kept, or nothing can be: either way there's no draft to give back.
  }
}

/** Deletes every account's drafts, or all but one account's. */
export async function clearFormDrafts(keep: { server: string; userId: string } | null, factory?: IDBFactory | null): Promise<void> {
  const db = await openOfflineDb(factory === undefined ? undefined : factory);
  const kept = keep && `${PREFIX}${encodeURIComponent(keep.server)}|${encodeURIComponent(keep.userId)}|`;
  await db.write(["meta"], (tx) => {
    const cursorRequest = tx.objectStore("meta").openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      const key = String(cursor.key);
      if (key.startsWith(PREFIX) && !(kept && key.startsWith(kept))) cursor.delete();
      cursor.continue();
    };
  });
}
