import type { NextConfig } from "next";

import { serviceWorkerHeaderRules } from "./src/lib/offline/headers";
import { securityHeaderRules } from "./src/lib/office/csp";

/*
 * The page Content-Security-Policy: only Tohyee itself may frame
 * its pages, and no <base> or plugin content. Forms only submit to Tohyee, and
 * images only come from Tohyee, data:/blob: URLs and LINZ's aerial tiles (the
 * Farming map, src/lib/farming/geometry.ts), so injected markup can't send
 * data elsewhere through a form or an image address. Scripts
 * aren't limited by this policy yet: a nonce-based script policy is sent
 * report-only by src/proxy.ts (see src/lib/security/script-policy.ts) until
 * every page is checked with it. The one exception is the PowerPoint add-in's slide
 * page, which Office frames: see src/lib/office/csp.ts.
 */

const nextConfig: NextConfig = {
  output: "standalone",
  // DuckDB (analytics) is a native module: loaded by Node, not bundled.
  // The MySQL and SQL Server drivers (analytics database sources) are
  // loaded by Node on the server too, only when a database source is used.
  // unzipper (the spreadsheet library reads .xlsx through it) names an
  // optional cloud storage package it only loads when asked to open a file
  // there, which Tohyee never does; bundled, that name can't be resolved.
  serverExternalPackages: ["@duckdb/node-api", "@duckdb/node-bindings", "mysql2", "mssql", "tedious", "unzipper"],
  // The fonts the server writes PDFs with (src/lib/pdf/writer.ts reads them
  // from the app's folder), so the standalone build and installers have them.
  outputFileTracingIncludes: {
    "/api/**": ["src/lib/pdf/fonts/*.ttf", "src/lib/pdf/fonts/OFL.txt"],
    // DuckDB's native library sits beside its .node file and is loaded by it
    // (libduckdb.so, duckdb.dll), so tracing doesn't see it.
    "/api/analytics/**": ["node_modules/@duckdb/node-api/**", "node_modules/@duckdb/node-bindings/**", "node_modules/@duckdb/node-bindings-*/**"],
  },
  // Security headers on every response. Framing is limited to
  // Tohyee's own origin, not forbidden: the bills inbox shows a PDF in an
  // iframe of the same origin (InboxItemPreview). 'self' is an origin, so
  // another install on the shared Tohyee address domain (x.<domain> framing
  // y.<domain>) is still refused. Only frame-ancestors for now; a full
  // Content-Security-Policy needs nonces for the inline theme script.
  //
  // The CSP isn't set on /api/ responses here: Next keeps a header set in this
  // config over the same header from a route, which would drop the sandbox
  // policy that stored files and logos are sent with. Those set their own
  // CSP including frame-ancestors (src/lib/api/upload.ts); X-Frame-Options
  // still covers every API response.
  async headers() {
    return [...securityHeaderRules(), ...serviceWorkerHeaderRules()];
  },
  // Folders a running copy writes real data into (backups, analytics' DuckDB
  // copies of the books, data) stay out of the routes' traces even if a
  // dynamic path makes the tracer pull in the project folder.
  // Only a safety net: it doesn't cover instrumentation.ts's trace. The real
  // fix is the turbopackIgnore hints on the dynamic paths themselves; the
  // build warns ("Dynamic filesystem access causes tracing of the whole
  // project") when a new one needs one. Keep this list to those folders: a
  // wider one (docs/**, dist/**, ...) also matches inside node_modules and
  // dropped Next's own runtime (next/dist) from the standalone build.
  outputFileTracingExcludes: {
    "/*": ["analytics/**", "backups/**", "data/**"],
  },
  // The CRM moved from /operations/crm to its own app at /crm; old links and
  // bookmarks still reach the same pages (with their ?query). /operations/crm
  // itself listed the companies.
  async redirects() {
    return [
      { source: "/operations/crm", destination: "/crm/companies", permanent: false },
      { source: "/operations/crm/:path+", destination: "/crm/:path+", permanent: false },
      // The Sales overview was folded into Invoices: what's owed shows on its Awaiting payment tab.
      { source: "/operations/sales", destination: "/operations/invoices", permanent: false },
    ];
  },
};

export default nextConfig;
