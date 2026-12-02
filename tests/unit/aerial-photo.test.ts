import { afterEach, describe, expect, it } from "vitest";
import { aerialPhoto, aerialTilePngUrl, fromPixel, OUTLINE_COLOUR, photoFrame, photoInput, toPixel } from "@/lib/farming/aerial-photo";
import type { PaddockGeometry } from "@/lib/farming/geometry";
import { setLinzFetchForTests } from "@/lib/farming/linz-data";
import { decodePng, encodePng } from "@/lib/farming/vegetation/png";

/** An aerial photo for a person's AI (LZ6-LZ8 in docs/ACCOUNTING-EXAMPLES.md). Pretend LINZ tiles of one flat colour. */

const KEY = "c01testkeyNOTREAL0000000000";
const CENTRE: [number, number] = [169.8005, -46.1805];

function flatTile(red: number, green: number, blue: number): Buffer {
  const pixels = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 256 * 256; i += 1) pixels.set([red, green, blue, 255], i * 4);
  return encodePng(256, 256, pixels);
}

describe("an aerial photo for the AI", () => {
  afterEach(() => setLinzFetchForTests(null));

  it("LZ6 frames whole tiles around a place, and says where its edges are", () => {
    const frame = photoFrame(CENTRE, 16, 3);
    expect(frame).toMatchObject({ zoom: 16, across: 3, widthPx: 768, heightPx: 768 });
    // The place is in the middle tile.
    const [x, y] = toPixel(frame, CENTRE);
    expect(x).toBeGreaterThanOrEqual(256);
    expect(x).toBeLessThan(512);
    expect(y).toBeGreaterThanOrEqual(256);
    expect(y).toBeLessThan(512);
    expect(frame.west).toBeLessThan(CENTRE[0]);
    expect(frame.east).toBeGreaterThan(CENTRE[0]);
    expect(frame.south).toBeLessThan(CENTRE[1]);
    expect(frame.north).toBeGreaterThan(CENTRE[1]);
    // About 1.65 m a pixel at 46° south, so about 1.27 km across.
    expect(frame.metresPerPixel).toBeCloseTo(1.66, 1);
    expect(fromPixel(frame, 0, 0)).toEqual([frame.west, frame.north]);
    expect(fromPixel(frame, 768, 768)).toEqual([frame.east, frame.south]);
    const back = fromPixel(frame, x, y);
    expect(back[0]).toBeCloseTo(CENTRE[0], 6);
    expect(back[1]).toBeCloseTo(CENTRE[1], 6);
    expect(photoFrame(CENTRE, 17, 2)).toMatchObject({ across: 2, widthPx: 512 });
    expect(photoInput({})).toEqual({ zoom: 16, across: 3 });
    expect(() => photoInput({ zoom: 25 })).toThrow("zoom is a whole number from 10 to 20");
    expect(() => photoInput({ across: 5 })).toThrow("across is 2 or 3");
  });

  it("LZ7 joins LINZ's tiles into one picture, grey where LINZ has none, with a shape drawn over it", async () => {
    const frame = photoFrame(CENTRE, 16, 2);
    const asked: string[] = [];
    setLinzFetchForTests(async (url) => {
      asked.push(url);
      const [, tx, ty] = /\/16\/(\d+)\/(\d+)\.png/.exec(url)!.map(Number);
      if (tx === frame.tileX + 1 && ty === frame.tileY + 1) return new Response(null, { status: 404 });
      return new Response(new Uint8Array(flatTile(tx === frame.tileX ? 10 : 200, 100, 50)), { status: 200 });
    });
    const [west, north] = fromPixel(frame, 20, 20);
    const [east, south] = fromPixel(frame, 120, 90);
    const outline: PaddockGeometry = { type: "Polygon", coordinates: [[[west, north], [east, north], [east, south], [west, south], [west, north]]] };
    const photo = await aerialPhoto(KEY, frame, [{ geometry: outline, colour: OUTLINE_COLOUR }]);
    expect(asked).toHaveLength(4);
    expect(asked).toContain(aerialTilePngUrl({ z: 16, x: frame.tileX, y: frame.tileY }, KEY));
    expect(photo.missingTiles).toBe(1);
    const picture = decodePng(photo.png);
    expect([picture.width, picture.height, picture.channels]).toEqual([512, 512, 4]);
    const at = (x: number, y: number) => Array.from(picture.data.slice((y * 512 + x) * 4, (y * 512 + x) * 4 + 3));
    expect(at(200, 200)).toEqual([10, 100, 50]);
    expect(at(300, 10)).toEqual([200, 100, 50]);
    expect(at(400, 400)).toEqual([128, 128, 128]);
    // The outline's top edge and a corner are red; inside it the photo shows.
    expect(at(70, 20)).toEqual(OUTLINE_COLOUR);
    expect(at(20, 50)).toEqual(OUTLINE_COLOUR);
    expect(at(70, 50)).toEqual([10, 100, 50]);
  });

  it("LZ8 a key LINZ refuses, and a picture Tohyee can't read, are said plainly", async () => {
    const frame = photoFrame(CENTRE, 16, 2);
    setLinzFetchForTests(async () => new Response("Invalid API key", { status: 400 }));
    await expect(aerialPhoto(KEY, frame, [])).rejects.toThrow("has probably run out");
    setLinzFetchForTests(async () => new Response(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]), { status: 200 }));
    await expect(aerialPhoto(KEY, frame, [])).rejects.toThrow("a kind of picture Tohyee can't read");
    setLinzFetchForTests(async () => {
      throw new Error("offline");
    });
    await expect(aerialPhoto(KEY, frame, [])).rejects.toThrow("couldn't be reached");
  });
});
