import { expect, it } from "vitest";
import { parsePhoto, phoneHash, newPhoneKey } from "@/lib/ai-workspace/phone-photo";

it("accepts a Shortcuts JPEG and keeps the optional order reference out of the filename", async () => {
  const data = new FormData();
  data.set("photo", new Blob([new Uint8Array([255, 216, 255, 224, 255, 217])]), "IMG_2.heic");
  data.set("note", "Order 95");
  const photo = await parsePhoto(new Request("https://example.test", { method: "POST", body: data }));
  expect(photo.fileName).toMatch(/^phone-.*\.jpg$/);
  expect(photo.note).toBe("Order 95");
  expect(photo.contentBase64).toBe("/9j/4P/Z");
});

it("refuses empty, disguised, malformed and oversized input", async () => {
  for (const body of ["", "%PDF", "invalid form", new Uint8Array(5_000_001)]) {
    const request = new Request("https://example.test", { method: "POST", body,
      headers: { "content-type": body === "invalid form" ? "multipart/form-data" : "image/jpeg" } });
    await expect(parsePhoto(request)).rejects.toThrow();
  }
});

it("accepts only a dedicated phone credential and stores its digest", () => {
  const key = newPhoneKey();
  expect(phoneHash("Bearer " + key)).toMatch(/^[a-f0-9]{64}$/);
  expect(phoneHash("Bearer " + key)).not.toBe(phoneHash("Bearer " + newPhoneKey()));
  for (const value of [null, key, "Bearer tohyee_ai_example", "Bearer " + key + "x"]) {
    expect(() => phoneHash(value)).toThrow();
  }
});
