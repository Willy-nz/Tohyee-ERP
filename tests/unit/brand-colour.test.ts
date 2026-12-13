import { expect, it } from "vitest";
import { brandHex, brandPalette, contrast } from "@/lib/organisations/brand-colour";

it("accepts only complete hex colours and normalises case", () => {
  expect(brandHex("#13aBef")).toBe("#13abef");
  for (const bad of [null, 12, {}, "#012", "#12345678", "abcdef", "#000000;display:none", "red", "#abcdef\n"]) {
    expect(brandHex(bad)).toBeNull();
    expect(brandPalette(bad)).toEqual(brandPalette(null));
  }
});

it("keeps light and dark actions and links readable, even for extreme colours", () => {
  for (const colour of ["#000000", "#ffffff", "#ffff00", "#00ffff", "#ff00ff", "#ff0000", "#2244ac", "#777777", "#068376"]) {
    const palette = brandPalette(colour);
    for (const tint of [palette.light, palette.lightHover]) {
      expect(contrast(tint, "#eef1f5")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tint, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    }
    for (const tint of [palette.dark, palette.darkHover]) {
      expect(contrast(tint, "#1d2635")).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tint, "#06172e")).toBeGreaterThanOrEqual(4.5);
    }
  }
});
