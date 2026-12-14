import { api } from "@/lib/client/api";
import { compressPhoto } from "@/lib/offline/photos";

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

/** Sends the file with its optional note. A camera photo goes up as a smaller copy (AIW21): quicker from a phone, and small enough for the AI to look at. */
export async function addFileForAi(organisationId: string, file: File, note: string | null): Promise<void> {
  const content = isCameraPhoto(file) ? await compressPhoto(file) : file;
  await api("/api/ai-workspace/files", { method: "POST", body: { organisationId, fileName: file.name, contentBase64: await readBase64(content), note: note || null } });
}
