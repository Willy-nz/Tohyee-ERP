import { api } from "@/lib/client/api";
import { compressPhoto, fitWithin, PHOTO_QUALITY } from "@/lib/offline/photos";

/*
 * Adding one file to Files for the AI from a signed-in page: the Files
 * screen's file picker, and pictures shared to the Android app (AIW22).
 */

/** A JPG over 1 MB is taken to be a camera photo; logos, screenshots and PNGs go up as they are. */
export const isCameraPhoto = (file: File) => /\.jpe?g$/i.test(file.name) && file.size > 1_000_000;

export function readBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const needsJpegCopy = (file: File) =>
  /\.(heic|heif|webp|avif)$/i.test(file.name) || /^image\/(heic|heif|webp|avif)$/i.test(file.type);

// Safari can decode HEIC on supported devices. Never label the original bytes as JPEG.
async function jpegCopy(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const size = fitWithin(image.naturalWidth, image.naturalHeight);
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY));
    if (!jpeg || jpeg.type !== "image/jpeg") throw new Error();
    return jpeg;
  } catch {
    throw new Error("This browser couldn't convert the photo. Choose a JPEG or PNG, or use the iPhone shortcut.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Sends the file with its optional note. A camera photo goes up as a smaller copy (AIW21): quicker from a phone, and small enough for the AI to look at. */
export async function addFileForAi(organisationId: string, file: File, note: string | null): Promise<void> {
  const convert = needsJpegCopy(file);
  const content = convert ? await jpegCopy(file) : isCameraPhoto(file) ? await compressPhoto(file) : file;
  const fileName = convert ? file.name.replace(/\.[^.]*$/, "").slice(0, 245) + ".jpg" : file.name;
  if (content.size > 10 * 1024 * 1024) throw new Error("Choose a file up to 10 MB.");
  await api("/api/ai-workspace/files", { method: "POST", body: { organisationId, fileName, contentBase64: await readBase64(content), note: note || null } });
}
