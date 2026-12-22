import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

/**
 * The phone menu is position: fixed inside the top bar. Any of these on the
 * bar makes the browser size the menu to the bar, a strip a few lines high.
 */
it("nothing on the top bar traps the phone menu inside it", () => {
  const css = readFileSync("src/components/app-shell.module.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]*\.topbar)\s*\{([^}]*)\}/g)].map((rule) => rule[2]).join("\n");
  expect(rules).not.toBe("");
  expect(rules).not.toMatch(/(^|[\s;])(-webkit-)?(backdrop-filter|filter|transform|perspective|contain|will-change|container-type)\s*:/);
});
