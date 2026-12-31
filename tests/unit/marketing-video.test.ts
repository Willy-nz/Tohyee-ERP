import { expect, it } from "vitest";
import { checkVideo, videoResponse } from "@/lib/marketing/video-rules";
import { adNeeds } from "@/lib/marketing/rules";
const mp4 = new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0,105,115,111,109,109,112,52,50]);
it("MKT18 checks MP4 bytes and refuses a renamed image or empty video", () => {
  expect(checkVideo("reel.mp4", mp4)).toBe("video/mp4");
  expect(() => checkVideo("reel.mp4", new Uint8Array(24))).toThrow();
  expect(() => checkVideo("reel.html", mp4)).toThrow();
  expect(() => checkVideo("reel.mp4", new Uint8Array())).toThrow();
});
it("MKT18 serves seek ranges, suffixes and unsatisfiable ranges", async () => {
  const response = videoResponse(mp4, "bytes=4-7");
  expect(response.status).toBe(206);
  expect(response.headers.get("content-range")).toBe("bytes 4-7/24");
  expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([102,116,121,112]);
  expect(videoResponse(mp4, "bytes=-4").headers.get("content-length")).toBe("4");
  expect(videoResponse(mp4, "bytes=24-").status).toBe(416);
  expect(videoResponse(mp4, "bytes=4-2").status).toBe(416);
  expect(videoResponse(mp4, null).status).toBe(200);
});
it("MKT18 a video is finished media and needs no picture headline", () => {
  expect(adNeeds({ format: "story", layout: "photo", headline: "", body: "Caption", hasPicture: false, hasVideo: true })).toEqual([]);
});
