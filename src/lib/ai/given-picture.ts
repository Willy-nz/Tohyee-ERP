import { aiFileImage } from "@/lib/ai-workspace/files";
import { fetchedWorkPhoto } from "@/lib/ai/work-photo-tools";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { publicFetch } from "@/lib/net/public-fetch";
import type { WorkPhotoPicture } from "@/lib/work-photos/client";

const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/** A JPG or PNG at a public https address (never this server or its network), at most 10 MB. */
async function pictureAt(urlInput: unknown, nameInput: unknown): Promise<{ fileName: string; content: Uint8Array }> {
  if (typeof urlInput !== "string" || !/^https:\/\//i.test(urlInput.trim())) throw new ValidationError("url must be an https:// address.");
  let response: Response;
  try {
    response = await publicFetch(urlInput.trim(), { maxBytes: PHOTO_MAX_BYTES, signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    throw new ValidationError(`Couldn't fetch the picture: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw new ValidationError(`Couldn't fetch the picture: the address answered ${response.status}.`);
  const content = new Uint8Array(await response.arrayBuffer());
  const png = content.length > 8 && content[0] === 0x89 && content[1] === 0x50 && content[2] === 0x4e && content[3] === 0x47;
  const jpg = content.length > 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff;
  if (!png && !jpg) throw new ValidationError("That address isn't a JPG or PNG picture.");
  const extension = png ? ".png" : ".jpg";
  const named = typeof nameInput === "string" && nameInput.trim() !== "" ? nameInput.trim() : (new URL(urlInput.trim()).pathname.split("/").pop() ?? "").replace(/[^A-Za-z0-9._ -]/g, "") || "photo";
  return { fileName: /\.(jpe?g|png)$/i.test(named) ? named : `${named.replace(/\.[A-Za-z0-9]+$/, "")}${extension}`, content };
}

/** The one picture or file an AI gave a tool: a work photo already fetched (workPhotoId, for tools that take one), left for it in Tohyee (uploadId), at a public address (url), or its own bytes. */
export async function givenPicture(tx: OrgTx, args: Record<string, unknown>, workPhotos?: ReadonlyMap<string, WorkPhotoPicture | Error>): Promise<{ fileName: unknown; content: Uint8Array }> {
  const given = [args.uploadId, workPhotos ? args.workPhotoId : null, args.url, args.contentBase64].filter((value) => value !== undefined && value !== null && value !== "").length;
  if (given !== 1) throw new ValidationError(`Give one of uploadId, ${workPhotos ? "workPhotoId, " : ""}url, or fileName with contentBase64. Nothing was attached.`);
  if (args.uploadId != null && args.uploadId !== "") return aiFileImage(tx, args.uploadId);
  if (workPhotos && args.workPhotoId != null && args.workPhotoId !== "") return fetchedWorkPhoto(workPhotos, args.workPhotoId);
  if (args.url != null && args.url !== "") return pictureAt(args.url, args.fileName);
  const text = typeof args.contentBase64 === "string" ? args.contentBase64.replace(/\s/g, "") : "";
  if (text === "" || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw new ValidationError("contentBase64 must be the file's bytes, base64 encoded. Nothing was attached.");
  return { fileName: args.fileName, content: new Uint8Array(Buffer.from(text, "base64")) };
}
