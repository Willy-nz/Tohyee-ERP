import { expect, it } from "vitest";
import { isCameraPhoto, needsJpegCopy } from "@/lib/client/ai-file-upload";

it("recognises phone formats by extension or MIME type", () => {
  expect(needsJpegCopy(new File([], "IMG_001.HEIC"))).toBe(true);
  expect(needsJpegCopy(new File([], "image", { type: "image/heif" }))).toBe(true);
  expect(needsJpegCopy(new File([], "photo.webp", { type: "image/webp" }))).toBe(true);
  expect(needsJpegCopy(new File([], "sample.xlsx"))).toBe(false);
  expect(needsJpegCopy(new File([], "scan.png", { type: "image/png" }))).toBe(false);
});

it("keeps small JPEGs and shrinks larger camera files", () => {
  expect(isCameraPhoto(new File([new Uint8Array(1_000_001)], "image.JPEG"))).toBe(true);
  expect(isCameraPhoto(new File([new Uint8Array(100)], "image.jpg"))).toBe(false);
});
