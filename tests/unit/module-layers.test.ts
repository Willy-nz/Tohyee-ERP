import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { CROSSINGS_FILE, LAYERS, loadedModules, readCrossings } from "../../scripts/module-layers.mjs";

/** The parts of src/lib only use the layers before them (docs/MODULE-BOUNDARIES.md). */
describe("module layers", () => {
  const listed = JSON.parse(fs.readFileSync(CROSSINGS_FILE, "utf8")) as string[];
  const { crossings, unplaced } = readCrossings() as { crossings: string[]; unplaced: string[] };

  it("every folder is in one layer", () => {
    const folders = (LAYERS as Array<{ folders: string[] }>).flatMap((layer) => layer.folders);
    expect(folders.filter((folder, index) => folders.indexOf(folder) !== index)).toEqual([]);
    expect(unplaced, "add new folders to a layer in scripts/module-layers.mjs").toEqual([]);
    expect(folders.filter((folder) => !fs.existsSync(`src/lib/${folder}`))).toEqual([]);
  });

  it("nothing new uses a later layer", () => {
    expect(crossings.filter((entry) => !listed.includes(entry)), "have the later part call this one, pass what's needed in, or move the shared code down").toEqual([]);
  });

  it("the list only has what still crosses", () => {
    expect(listed.filter((entry) => !crossings.includes(entry)), "run: node scripts/module-layers.mjs --write").toEqual([]);
  });

  it("counts what's loaded, not types", () => {
    const text = `
      import type { A } from "@/lib/a/x";
      import { type B } from "@/lib/b/x";
      import { type C, c } from "@/lib/c/x";
      import "@/lib/d/x";
      export { e } from "@/lib/e/x";
      export type { F } from "@/lib/f/x";
      // import { g } from "@/lib/g/x";
      const h = () => import("@/lib/h/x");
    `;
    expect(loadedModules(text)).toEqual(["@/lib/c/x", "@/lib/d/x", "@/lib/e/x", "@/lib/h/x"]);
  });
});
