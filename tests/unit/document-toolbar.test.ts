import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DocumentToolbar, useDocumentList } from "@/components/document-list-controls";

vi.mock("@/components/hooks", () => ({ useHydrated: () => false }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => ({ user: { id: "viewer" } }) }));

function Example({ kind }: { kind: "bills" | "invoices" }) {
  const { controls } = useDocumentList("books", kind);
  return createElement(DocumentToolbar, {
    columns: controls,
    children: createElement("input", { type: "search", "aria-label": "Find" }),
    save: createElement("a", { href: "/saved" }, "Save this view"),
  });
}

it("keeps search and save outside the collapsed column picker for both lists", () => {
  for (const kind of ["bills", "invoices"] as const) {
    const html = renderToStaticMarkup(createElement(Example, { kind }));
    const [toolbar, panel] = html.split("<details");
    expect(toolbar).toContain('type="search"');
    expect(toolbar).toContain('href="/saved"');
    expect(panel.split(">")[0]).not.toContain("open");
    expect(panel).toContain("Custom fields");
    expect(panel.includes("Salesperson")).toBe(kind === "invoices");
    expect(panel.includes("Reference")).toBe(kind === "invoices");
  }
});
