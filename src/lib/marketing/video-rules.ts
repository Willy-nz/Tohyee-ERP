import { ValidationError } from "@/lib/errors";

export const MAX_VIDEO_BYTES = 10 * 1024 * 1024;
/** Container signature only; browser playback determines codec support. No remote URLs. */
export function checkVideo(name: string, content: Uint8Array): "video/mp4" {
  const text = (start: number, end: number) => String.fromCharCode(...content.slice(start, end));
  if (content.length > MAX_VIDEO_BYTES) throw new ValidationError("Choose an MP4 up to 10 MB.");
  const size = content.length >= 4 ? new DataView(content.buffer, content.byteOffset, content.byteLength).getUint32(0) : 0;
  if (!/\.mp4$/i.test(name) || content.length < 24 || text(4, 8) !== "ftyp" || size < 16 || size > content.length || !["isom", "iso2", "mp41", "mp42", "avc1", "M4V "].includes(text(8, 12))) {
    throw new ValidationError("Choose an MP4 video. Export as H.264 with AAC audio for playback on phones.");
  }
  return "video/mp4";
}

/** Single byte ranges let the native player seek, including Safari's initial probe. */
export function videoResponse(content: Uint8Array, range: string | null, download = false): Response {
  const total = content.length;
  const headers = new Headers({ "content-type": "video/mp4", "cache-control": "private, no-store", "accept-ranges": "bytes", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'; frame-ancestors 'self'", "content-disposition": `${download ? "attachment" : "inline"}; filename="marketing-video.mp4"` });
  let start = 0, end = total - 1;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
      end = match[1] && match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
    } else start = total;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= total) {
      headers.set("content-range", `bytes */${total}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("content-range", `bytes ${start}-${end}/${total}`);
  }
  headers.set("content-length", String(end - start + 1));
  return new Response(new Uint8Array(content.slice(start, end + 1)), { status: range ? 206 : 200, headers });
}
