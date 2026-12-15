import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { WorkshopJobList } from "@/components/workshop-job-list";
import type { Job } from "@/lib/workshop/jobs";

function row(job: Partial<Job>) {
  const html = renderToStaticMarkup(createElement(WorkshopJobList, {
    jobs: [{ id: "12", daysAtStage: null, state: "open", description: "Silver ring", orderName: "#107", ...job } as Job],
    organisationId: "1", onOpen: () => {}, onToggle: () => {}, picked: [], pickedKind: null,
    canBatch: false, sendableTo: () => "casting" as const,
  }));
  expect(html).not.toContain("checkbox");
  return html;
}

it("keeps the rush and redo flags when the deadline takes priority", () => {
  const html = row({ redo: "casting", urgency: { level: "overdue", rank: 0, dueIn: -1, why: null, rush: true } });
  expect(html).toContain("1 day overdue");
  expect(html).toContain("Rush");
  expect(html).toContain("Redo");
});

it("shows a single deadline for a kit due today, with its exact date", () => {
  const html = row({ kind: "kit", dueOn: "2026-12-16", urgency: { level: "soon", rank: 3, dueIn: 0, why: null, rush: false } });
  expect(html).toContain("Kit");
  expect(html).toContain("Due today");
  expect(html).toContain('dateTime="2026-12-16"');
  expect(html.match(/Due /g)).toHaveLength(1);
});
