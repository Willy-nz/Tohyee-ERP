import { createHash, randomBytes, randomUUID } from "node:crypto";
import { PayloadTooLargeError, UnauthorizedError, ValidationError } from "@/lib/errors";
import { readLimitedBytes } from "@/lib/net/limited-body";
import { checkAttachment } from "@/lib/records/file-types";

// Keep each new picture small enough for read_ai_upload to show before filing.
const LIMIT = 5_000_000;

export function newPhoneKey() {
  return "tohyee_photo_" + randomBytes(32).toString("hex");
}

export function phoneHash(header: string | null) {
  const token = /^Bearer (tohyee_photo_[a-f0-9]{64})$/.exec(header ?? "")?.[1];
  if (!token) throw new UnauthorizedError("Supply a photo upload key.");
  return createHash("sha256").update(token).digest("hex");
}

export async function parsePhoto(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  const multipart = /^multipart\/form-data\b/i.test(type);
  let bytes = await readLimitedBytes(request, LIMIT + (multipart ? 16384 : 0), "The photo");
  let note: string | null = null;
  if (multipart) {
    const form = await new Response(new Uint8Array(bytes), { headers: { "content-type": type } }).formData().catch(() => null);
    const photo = form?.get("photo");
    if (!form || !(photo instanceof Blob) || form.getAll("photo").length !== 1) throw new ValidationError("Send one photo at a time.");
    const label = form.get("note");
    if (label !== null && typeof label !== "string") throw new ValidationError("The note must be text.");
    note = label;
    bytes = Buffer.from(await photo.arrayBuffer());
  }
  if (bytes.length > LIMIT) throw new PayloadTooLargeError("Resize the photo to 5 MB or less.");
  const fileName = "phone-" + randomUUID() + (bytes[0] === 137 ? ".png" : ".jpg");
  checkAttachment(fileName, bytes);
  return { fileName, contentBase64: bytes.toString("base64"), note };
}
