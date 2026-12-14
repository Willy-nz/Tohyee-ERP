import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("uses the same Tohyee artwork in the app and its launchers", () => {
  const master = readFileSync("public/icons/tohyee-512.png");
  const svg = readFileSync("src/app/icon.svg", "utf8");
  expect(svg.includes("data:image/png;base64," + master.toString("base64"))).toBe(true);
  for (const file of ["assets/logo.svg", "assets/favicon.svg", "android-shell/www/icon.svg", "website/logo.svg", "website/favicon.svg"]) {
    expect(readFileSync(file, "utf8") === svg, file).toBe(true);
  }
  for (const [path, size] of [
    ["src/app/apple-icon.png", 180], ["public/icons/tohyee-192.png", 192],
    ["public/icons/tohyee-512.png", 512], ["public/icons/tohyee-maskable-512.png", 512],
  ] as const) {
    const png = readFileSync(path);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
  }
});

