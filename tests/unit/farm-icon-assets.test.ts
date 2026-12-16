import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppIcon } from "@/components/app-icon";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ICON_NAMES = [
  "farm-walk", "mob-in", "mob-out", "cover-reading", "feed", "rain-gauge", "move-mob",
  "births", "deaths", "treatment", "hazard", "near-miss", "incident", "irrigation", "pond-level",
  "log", "more", "pasture", "fertiliser", "rainfall", "soil-test", "tractor", "medicines",
  "animal-tag", "stock-truck", "vet", "delivery", "contractor", "meeting", "deadline",
  "sun", "cloud", "rain", "wind", "frost",
] as const;

function iconFile(folder: string, name: string) {
  return path.resolve(import.meta.dirname, "../../", folder, name + ".png");
}

function pngDimensionsAndType(filename: string) {
  const header = Buffer.alloc(26);
  const fd = fs.openSync(filename, "r");
  try {
    const bytes = fs.readSync(fd, header, 0, header.length, 0);
    expect(bytes).toBe(header.length);
  } finally {
    fs.closeSync(fd);
  }
  expect(header.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(header.toString("ascii", 12, 16)).toBe("IHDR");
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20), colourType: header[25] };
}

// The pictures are the illustrated set of 28-29 November 2026 (docs/ICON-MASTER-STYLE.md): square PNGs with a
// transparent background, small enough for a phone to fetch and keep offline. The 35 farm pictures are 160px; the
// shared ones are 160px or 120px. (design-assets/farm-icons/masters-1024 holds the earlier artwork's working copies.)
describe("illustration files", () => {
  const folder = path.resolve(import.meta.dirname, "../../public/illustrations/icons");
  const pngs = fs.readdirSync(folder).filter((file) => file.endsWith(".png"));

  it("has the 35 farm pictures at 160px", () => {
    expect(ICON_NAMES).toHaveLength(35);
    for (const name of ICON_NAMES) {
      const { width, height } = pngDimensionsAndType(iconFile("public/illustrations/icons", name));
      expect({ name, width, height }).toEqual({ name, width: 160, height: 160 });
    }
  });

  it("keeps every picture square, big enough to show, with room for transparency, and light to fetch", () => {
    expect(pngs.length).toBeGreaterThanOrEqual(100);
    let bytes = 0;
    for (const file of pngs) {
      const { width, height, colourType } = pngDimensionsAndType(path.join(folder, file));
      expect(width, file).toBe(height);
      // 120px is 2.5 times the 48px they're mostly shown at; anything smaller is soft on a phone.
      expect(width, file).toBeGreaterThanOrEqual(120);
      // Palette (3, with a transparency table) or RGBA (6): never a format with no transparency.
      expect([3, 6], file).toContain(colourType);
      bytes += fs.statSync(path.join(folder, file)).size;
    }
    // All of them together stay under 1 MB.
    expect(bytes).toBeLessThan(1_000_000);
  });
});

it("renders all field actions as inline vectors even without a network connection", () => {
  for (const name of ICON_NAMES) {
    const icon = renderToStaticMarkup(createElement(AppIcon, { name }));
    expect(icon, name).toContain('stroke="currentColor"');
    expect(icon, name).toContain('aria-hidden="true"');
    expect(icon, name).not.toMatch(/href=|<img|url\(/);
  }
});
