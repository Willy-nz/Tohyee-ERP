/*
 * Which part of src/lib may use which (docs/MODULE-BOUNDARIES.md). A part may
 * use its own layer and the ones before it, never a later one. Type-only
 * imports don't count: they're gone once it's built.
 *
 * `node scripts/module-layers.mjs` lists what still crosses, and
 * `node scripts/module-layers.mjs --write` rewrites the list after some have
 * been removed. tests/unit/module-layers.test.ts fails on a new crossing, on
 * one in the list that's gone, and on a folder that's in no layer.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const LAYERS = [
  { name: "Foundations", folders: ["charts", "db", "lists", "location", "money", "net", "network", "people", "spreadsheets", "ui", "xml", "zip"] },
  { name: "People and the server", folders: ["api", "auth", "backup-server", "backups", "email", "organisations", "remote", "security", "server-admin", "server-stats", "updates", "users"] },
  { name: "The books' core", folders: ["accounts", "contacts", "custom-fields", "customers", "documents", "fx", "inventory", "items", "ledger", "pdf", "record-types", "records", "salespeople", "tracking"] },
  {
    name: "Accounting",
    folders: ["approvals", "bank", "batches", "bills", "books-check", "budgets", "cash-flow", "credit-notes", "expense-claims", "fixed-assets", "import", "invoices", "organisation-settings", "payments", "period-close", "printed-documents", "purchase-orders", "quotes", "repeating", "reports", "sales-orders", "supplier-credit-notes", "tax"],
  },
  {
    name: "Modules",
    folders: [
      "analytics", "camera-postbox", "chat", "commentary", "consolidation", "crm", "document-emails", "effluent", "farm-apps", "farming", "livestock", "marketing", "payroll", "private-mail", "projects", "rd", "safety",
      "sales-platforms", "saved-searches", "security-cameras", "shared-calendar", "work-photos", "signing", "social", "spreading", "virtual-fencing", "weather", "workshop",
    ],
  },
  { name: "Across everything", folders: ["ai", "ai-workspace", "client", "dashboard", "demo", "native", "notices", "office", "offline", "search"] },
];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CROSSINGS_FILE = path.join(ROOT, "scripts", "module-crossings.json");

const layerOf = new Map(LAYERS.flatMap((layer, index) => layer.folders.map((folder) => [folder, index])));

function filesIn(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    return entry.isDirectory() ? filesIn(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

/** The modules a source file loads: imports and re-exports with a value in them, and import(). */
export function loadedModules(text, fileName = "file.ts") {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, false, fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const onlyTypes = (elements) => elements.length > 0 && elements.every((element) => element.isTypeOnly);
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const typeOnly = clause && (clause.isTypeOnly || (!clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) && onlyTypes(clause.namedBindings.elements)));
      if (!typeOnly) found.push(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      if (!node.isTypeOnly && !(node.exportClause && ts.isNamedExports(node.exportClause) && onlyTypes(node.exportClause.elements))) found.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      found.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** What crosses now, as "file -> folder", and folders that are in no layer. */
export function readCrossings(root = ROOT) {
  const lib = path.join(root, "src", "lib");
  const crossings = new Set();
  const folders = fs.readdirSync(lib, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  for (const folder of folders) {
    for (const file of filesIn(path.join(lib, folder))) {
      for (const loaded of loadedModules(fs.readFileSync(file, "utf8"), file)) {
        const target = loaded.startsWith("@/lib/") ? path.join(lib, loaded.slice(6)) : loaded.startsWith(".") ? path.resolve(path.dirname(file), loaded) : null;
        if (!target || !target.startsWith(lib + path.sep)) continue;
        const to = path.relative(lib, target).split(path.sep)[0];
        if (to !== folder && (layerOf.get(to) ?? -1) > (layerOf.get(folder) ?? Infinity)) crossings.add(`${path.relative(root, file).split(path.sep).join("/")} -> ${to}`);
      }
    }
  }
  return { crossings: [...crossings].sort(), unplaced: folders.filter((folder) => !layerOf.has(folder)) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { crossings, unplaced } = readCrossings();
  if (unplaced.length > 0) console.log(`In no layer: ${unplaced.join(", ")}`);
  if (process.argv.includes("--write")) {
    fs.writeFileSync(CROSSINGS_FILE, `${JSON.stringify(crossings, null, 2)}\n`);
    console.log(`${crossings.length} crossings written.`);
  } else console.log(`${crossings.join("\n")}\n${crossings.length} crossings.`);
}
