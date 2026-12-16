import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { TodayRows } from "@/components/farm-today-rows";

function render(count: number) {
  const rows = Array.from({ length: count }, (_, i) => ({
    key: String(i), title: `Visit paddock ${i + 1}`, detail: "10:00 · to confirm", icon: "calendar" as const,
  }));
  return renderToStaticMarkup(createElement(TodayRows, { label: "Jobs", more: "today", rows }));
}

it("keeps short lists visible and offers every additional job with its details", () => {
  expect(render(4)).not.toContain("<details");
  const [preview, more] = render(12).split("<details");
  expect(preview).toContain("Visit paddock 4");
  expect(preview).not.toContain("Visit paddock 5");
  expect(more).toContain("8 more today");
  expect(more).toContain("Visit paddock 12");
  expect(more.match(/10:00 · to confirm/g)).toHaveLength(8);
});
