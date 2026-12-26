import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "../../src/app/globals.css"), "utf8");

it("tick boxes and radio buttons keep an outline for the keyboard, after the rule that takes it off other fields", () => {
  const removed = css.indexOf("textarea:focus-visible {\n  outline: none;");
  const kept = css.search(/input\[type="checkbox"\]:focus-visible,\s*input\[type="radio"\]:focus-visible \{\s*outline: 2px solid var\(--accent\);/);
  expect(removed).toBeGreaterThan(-1);
  expect(kept).toBeGreaterThan(removed);
});

it("fields have an outline in contrast themes, which drop shadows", () => {
  expect(css).toMatch(/@media \(forced-colors: active\) \{\s*input:focus-visible,\s*select:focus-visible,\s*textarea:focus-visible \{\s*outline: 2px solid Highlight;/);
});
