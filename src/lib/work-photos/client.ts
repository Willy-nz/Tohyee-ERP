import { ConflictError, NotFoundError, UnavailableError, ValidationError } from "@/lib/errors";
import { fetchChecked } from "@/lib/net/checked-connect";
import { readLimitedBytes } from "@/lib/net/limited-body";
import { checkMailHost } from "@/lib/net/mail-host";
import type { WorkPhoto } from "@/lib/work-photos/types";

/*
 * Asking a BooBooHome for what's in its Work folder (WPH1-WPH6). It has one
 * read-only address for this, which its key opens and nothing else. The
 * address is either on the internet over https, checked at every connection,
 * or a BooBooHome on this same computer (localhost), which only a server
 * admin can link.
 */

export type WorkPhotoTarget = { address: string; key: string };

const KEY = /^booboo_work_[A-Za-z0-9_-]{43}$/;
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MORE = /^\d{1,16}_[0-9a-f-]{36}$/;
const MAX_LIST_BYTES = 512 * 1024;
const WAIT_MS = 15_000;

const onThisComputer = (host: string) => host === "localhost" || host === "127.0.0.1";

export function parseWorkPhotoKey(input: unknown): string {
  const key = typeof input === "string" ? input.trim() : "";
  if (!KEY.test(key)) throw new ValidationError("That doesn't look like a whole key. In BooBooHome, open More, then Work photos in Tohyee, and copy it again.");
  return key;
}

/** The address as it's kept, and whether it's this computer. */
export function parseWorkPhotoAddress(input: unknown): { address: string; local: boolean } {
  let url: URL;
  try {
    url = new URL(typeof input === "string" ? input.trim() : "");
  } catch {
    throw new ValidationError("BooBooHome's address should look like http://localhost:8099.");
  }
  const local = onThisComputer(url.hostname);
  if (url.username || url.password || !(url.protocol === "https:" || (url.protocol === "http:" && local)) || url.origin.length > 300) {
    throw new ValidationError("Use BooBooHome's https address, or http://localhost:8099 when it's on the same computer as Tohyee.");
  }
  return { address: url.origin, local };
}

export function parseWorkPhotoId(input: unknown): string {
  if (typeof input !== "string" || !ID.test(input)) throw new NotFoundError("That photo isn't there any more.");
  return input;
}

async function ask(target: WorkPhotoTarget, path: string, options: { range?: string | null; signal?: AbortSignal; api?: "work" | "kitchen"; body?: string } = {}): Promise<Response> {
  const { address, local } = parseWorkPhotoAddress(target.address);
  const away = "Can't reach BooBooHome just now. Check it's running, then try again.";
  let addresses = ["127.0.0.1"];
  if (!local) {
    const checked = await checkMailHost(new URL(address).hostname);
    if (!checked.ok) {
      if (checked.reason === "local") throw new ValidationError("That address is on this server's own network. If BooBooHome is on the same computer as Tohyee, use http://localhost:8099.");
      throw new UnavailableError(away);
    }
    addresses = checked.addresses;
  }
  // The wait is for an answer to start: a long video then takes as long as it's watched.
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  const headers: Record<string, string> = { authorization: `Bearer ${target.key}` };
  if (options.range) headers.range = options.range;
  if (options.body !== undefined) headers["content-type"] = "application/json";
  let response: Response;
  try {
    response = await fetchChecked(`${address}/api/${options.api ?? "work"}/v1${path ? `/${path}` : ""}`, { headers, ...(options.body === undefined ? {} : { method: "POST", body: options.body }), signal: options.signal ? AbortSignal.any([stop.signal, options.signal]) : stop.signal }, addresses);
  } catch {
    throw new UnavailableError(away);
  } finally {
    clearTimeout(timer);
  }
  if (response.ok || response.status === 416) return response;
  if (options.api === "kitchen" && (response.status === 400 || response.status === 403 || response.status === 404)) throw new ConflictError(await kitchenRefusal(response));
  await response.body?.cancel();
  if (response.status === 401) throw new ConflictError("BooBooHome didn't accept the key. Make a new one there, then link it again.");
  if (response.status === 404) throw new NotFoundError("That isn't in BooBooHome's Work folder any more. If nothing shows, BooBooHome may need updating.");
  if (response.status === 429) throw new UnavailableError("BooBooHome is busy. Try again in a minute.");
  throw new UnavailableError(away);
}

function toPhoto(input: unknown): WorkPhoto | null {
  if (!input || typeof input !== "object") return null;
  const { id, kind, name, taken, bytes, picture } = input as Record<string, unknown>;
  if (typeof id !== "string" || !ID.test(id) || (kind !== "photo" && kind !== "video") || typeof name !== "string") return null;
  if (typeof taken !== "number" || !(Math.abs(taken) < 8.64e15) || typeof bytes !== "number" || !Number.isSafeInteger(bytes)) return null;
  return { id, kind, name: name.slice(0, 255), takenAt: new Date(taken).toISOString(), bytes, hasPicture: picture === true };
}

/** A page of the Work folder, newest first (WPH2). */
export async function listWorkPhotos(target: WorkPhotoTarget, before: string | null): Promise<{ items: WorkPhoto[]; more: string | null; problem: string | null }> {
  // All of it has to come in time, not only its start.
  const stop = AbortSignal.timeout(WAIT_MS);
  const response = await ask(target, `list${before && MORE.test(before) ? `?before=${before}` : ""}`, { signal: stop });
  let answer: Record<string, unknown>;
  try {
    answer = JSON.parse((await readLimitedBytes(response, MAX_LIST_BYTES, "BooBooHome's answer")).toString("utf8")) as Record<string, unknown>;
    if (!Array.isArray(answer.items)) throw new Error("no items");
  } catch {
    if (stop.aborted) throw new UnavailableError("BooBooHome is taking too long to answer. Try again soon.");
    throw new UnavailableError("That address answered, but it isn't a BooBooHome that can share its Work folder. It may need updating.");
  }
  return {
    items: (answer.items as unknown[]).slice(0, 200).flatMap((item) => toPhoto(item) ?? []),
    more: typeof answer.more === "string" && MORE.test(answer.more) ? answer.more : null,
    problem: typeof answer.problem === "string" ? answer.problem.slice(0, 300) : null,
  };
}

/** What a browser may show as part of Tohyee. Anything else only downloads. */
const SHOWS = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "video/mp4", "video/quicktime"]);
const PATHS = { small: "s.jpg", large: "l.jpg", original: "original" } as const;
export type WorkPhotoSize = keyof typeof PATHS;
export const isWorkPhotoSize = (input: unknown): input is WorkPhotoSize => typeof input === "string" && Object.hasOwn(PATHS, input);

/** Passes one picture, or a video a part at a time, through from BooBooHome without keeping it (WPH3, WPH4). */
export async function workPhotoFile(target: WorkPhotoTarget, id: string, size: WorkPhotoSize, options: { range: string | null; download: boolean; signal?: AbortSignal }): Promise<Response> {
  const range = size === "original" && options.range && /^bytes=\d*-\d*$/.test(options.range) ? options.range : null;
  const response = await ask(target, `${parseWorkPhotoId(id)}/${PATHS[size]}`, { range, signal: options.signal });
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const shows = SHOWS.has(type) && (size === "original" || type === "image/jpeg");
  if (size !== "original" && !shows) {
    await response.body?.cancel();
    throw new NotFoundError("There's no picture of that one.");
  }
  const headers = new Headers({
    "content-type": shows ? type : "application/octet-stream",
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; sandbox",
  });
  for (const name of ["content-length", "content-range", "accept-ranges"]) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  // BooBooHome's own file name, when it's in the plain form it sends.
  const name = /filename\*=UTF-8''([A-Za-z0-9%._~!$&+^`|-]+)$/.exec(response.headers.get("content-disposition") ?? "")?.[1];
  if (size === "original") headers.set("content-disposition", `${shows && !options.download ? "inline" : "attachment"}${name ? `; filename*=UTF-8''${name}` : ""}`);
  return new Response(response.body, { status: response.status, headers });
}

/** The most one picture may be: what a report's image and a look by an AI allow. */
const MAX_PICTURE_BYTES = 5 * 1024 * 1024;
export type WorkPhotoPicture = { fileName: string; contentType: "image/jpeg"; content: Buffer };

/** The name a photo has in BooBooHome, from its first byte's headers. */
async function nameOf(target: WorkPhotoTarget, id: string): Promise<string> {
  const response = await ask(target, `${id}/${PATHS.original}`, { range: "bytes=0-0" });
  await response.body?.cancel();
  const sent = /filename\*=UTF-8''([A-Za-z0-9%._~!$&+^`|-]+)$/.exec(response.headers.get("content-disposition") ?? "")?.[1];
  try {
    return (sent ? decodeURIComponent(sent) : "work photo").slice(0, 200);
  } catch {
    return "work photo";
  }
}

/**
 * One picture to keep: on a report, on a job, or for an AI to look at (WPH8,
 * WPH9). It's BooBooHome's screen-sized JPEG (1,920 pixels at most), which
 * never says where the photo was taken. A video gives its preview picture,
 * when it has one.
 */
export async function workPhotoPicture(target: WorkPhotoTarget, idInput: unknown): Promise<WorkPhotoPicture> {
  const id = parseWorkPhotoId(idInput);
  const response = await workPhotoFile(target, id, "large", { range: null, download: false }).catch((error: unknown) => {
    if (error instanceof NotFoundError) throw new NotFoundError("There's no picture to use. It's a video without a preview picture, or it isn't in BooBooHome's Work folder any more.");
    throw error;
  });
  const content = await readLimitedBytes(response, MAX_PICTURE_BYTES, "That picture");
  if (!(content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff)) throw new UnavailableError("BooBooHome didn't send a picture for that one.");
  const name = (await nameOf(target, id)).replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/[^\p{L}\p{N}._ ()-]+/gu, " ").trim();
  return { fileName: `${name.slice(0, 120) || "work photo"}.jpg`, contentType: "image/jpeg", content };
}

/** A clip to use by pointing at it (MKT18): that it's there, that it's a video, and its name. Only its first byte is asked for. */
export async function workVideo(target: WorkPhotoTarget, idInput: unknown): Promise<{ id: string; name: string }> {
  const id = parseWorkPhotoId(idInput);
  const response = await workPhotoFile(target, id, "original", { range: "bytes=0-0", download: false });
  await response.body?.cancel();
  if (!(response.headers.get("content-type") ?? "").startsWith("video/")) throw new ValidationError("Choose a video: an MP4 or MOV.");
  return { id, name: await nameOf(target, id) };
}

/** A photo to use by pointing at it (MKT38): that it's there, isn't a video and can be shown, and its name. */
export async function workPicture(target: WorkPhotoTarget, idInput: unknown): Promise<{ id: string; name: string }> {
  const id = parseWorkPhotoId(idInput);
  const original = await ask(target, `${id}/${PATHS.original}`, { range: "bytes=0-0" });
  await original.body?.cancel();
  if ((original.headers.get("content-type") ?? "").trim().toLowerCase().startsWith("video/")) throw new ValidationError("Choose a photo.");
  await (await workPhotoFile(target, id, "small", { range: null, download: false })).body?.cancel();
  return { id, name: await nameOf(target, id) };
}

/** Where the list carries on from after this item. */
export const afterWorkPhoto = (photo: Pick<WorkPhoto, "id" | "takenAt">) => `${new Date(photo.takenAt).getTime()}_${photo.id}`;

const MAX_KITCHEN_BYTES = 1024 * 1024;

/** Why the fridge said no, in BooBooHome's words. An older BooBooHome doesn't have one. */
async function kitchenRefusal(response: Response): Promise<string> {
  const old = "This BooBooHome doesn't have the fridge yet. Update it, then try again.";
  try {
    const answer = JSON.parse((await readLimitedBytes(response, 10_000, "BooBooHome's answer")).toString("utf8")) as { error?: unknown };
    if (typeof answer.error !== "string" || /doesn't have that/.test(answer.error)) return old;
    return answer.error.slice(0, 300);
  } catch {
    return old;
  }
}

/** A photo someone took of the fridge, freezers or pantry for their AI to look at (HKT4). BooBooHome made it smaller and took out where it was taken. */
export async function homeKitchenPhoto(target: WorkPhotoTarget, idInput: unknown): Promise<WorkPhotoPicture> {
  if (typeof idInput !== "string" || !/^[0-9a-f]{24}$/.test(idInput)) throw new NotFoundError("That photo isn't there. get_home_kitchen lists the ones waiting.");
  const content = await readLimitedBytes(await ask(target, `photo/${idInput}`, { api: "kitchen" }), MAX_PICTURE_BYTES, "That picture");
  if (!(content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff)) throw new UnavailableError("BooBooHome didn't send a picture for that one.");
  return { fileName: "fridge.jpg", contentType: "image/jpeg", content };
}

/** What's in the linked BooBooHome's fridge, freezer and pantry, its groceries and its meals (HKT1), or the result of a change to the first two (HKT2). */
export async function homeKitchen(target: WorkPhotoTarget, change?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await ask(target, "", { api: "kitchen", ...(change ? { body: JSON.stringify(change) } : {}) });
  try {
    const answer: unknown = JSON.parse((await readLimitedBytes(response, MAX_KITCHEN_BYTES, "BooBooHome's answer")).toString("utf8"));
    if (!answer || typeof answer !== "object" || Array.isArray(answer)) throw new Error("not an object");
    return answer as Record<string, unknown>;
  } catch {
    throw new UnavailableError("BooBooHome's answer about the fridge didn't make sense. It may need updating.");
  }
}
