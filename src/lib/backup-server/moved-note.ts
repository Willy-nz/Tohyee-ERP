import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { serverRecoveryKey } from "@/lib/backups/recovery-key";

/*
 * The "main has moved" note a new main leaves in the backups folder for the
 * old one (BKS16, BKS17). Both servers hold the main's recovery key, so the
 * note carries a code made with it: a note without a right one doesn't stop
 * a server.
 */

export type MainMoved = { serverId: string; at: string; byEmail: string };
type SignedNote = MainMoved & { keyVersion?: unknown; code?: unknown };

/** How far ahead of this server's clock the other one's may be. */
export const MAX_CLOCK_AHEAD_MS = 24 * 60 * 60 * 1000;

function codeFor(key: Buffer, note: MainMoved): Buffer {
  const noteKey = Buffer.from(hkdfSync("sha256", key, Buffer.alloc(0), "tohyee main moved note 1", 32));
  return createHmac("sha256", noteKey).update(JSON.stringify([note.serverId, note.at, note.byEmail])).digest();
}

/** The note as it's written, with its code when this server has the main's recovery key. */
export function writtenNote(note: MainMoved, recoveryKey: { version: number; key: Buffer } | null): string {
  return JSON.stringify(recoveryKey ? { ...note, keyVersion: recoveryKey.version, code: codeFor(recoveryKey.key, note).toString("hex") } : note, null, 2);
}

/**
 * Reads a note on a main server. `trusted` when its code was made with one of
 * this server's own recovery keys and its time isn't in the future. Null when
 * it isn't a note at all.
 */
export async function readNote(text: string, now: Date): Promise<{ note: MainMoved; trusted: boolean } | null> {
  let parsed: SignedNote;
  try {
    parsed = JSON.parse(text) as SignedNote;
  } catch {
    return null;
  }
  if (typeof parsed?.serverId !== "string" || typeof parsed.at !== "string") return null;
  const at = new Date(parsed.at).getTime();
  if (!Number.isFinite(at)) return null;
  const note: MainMoved = { serverId: parsed.serverId, at: parsed.at, byEmail: typeof parsed.byEmail === "string" ? parsed.byEmail : "" };
  if (at > now.getTime() + MAX_CLOCK_AHEAD_MS) return { note, trusted: false };
  if (typeof parsed.keyVersion !== "number" || !Number.isInteger(parsed.keyVersion) || typeof parsed.code !== "string" || !/^[0-9a-f]{64}$/.test(parsed.code)) return { note, trusted: false };
  const key = await serverRecoveryKey(parsed.keyVersion);
  return { note, trusted: key !== null && timingSafeEqual(codeFor(key.key, note), Buffer.from(parsed.code, "hex")) };
}
